-- Curso On é de quem cria e vende cursos para o ENEM (docs/escopo.md).
--
--   * Todo curso publicado tem preço (mínimo R$ 5,00). Não existe curso grátis.
--   * Acesso só por compra (webhook da Stripe) ou liberado pelo dono do curso.
--     A matrícula 'free' e a função enroll_free deixam de existir.
--   * Papéis: 'aluno' (padrão), 'professor' e 'dono' (a primeira conta da
--     instalação). Só professor e dono criam cursos.
--   * Temas de redação só aparecem para quem está matriculado no curso.

-- ---------------------------------------------------------------- Papéis

alter table public.profiles
  add column if not exists role text not null default 'aluno'
    check (role in ('aluno', 'professor', 'dono'));

-- Só existe um dono por instalação.
create unique index if not exists profiles_one_dono on public.profiles (role) where role = 'dono';

-- Quem já tinha curso vira professor; o primeiro deles (ou a primeira conta,
-- se ninguém tem curso) vira dono.
update public.profiles p set role = 'professor'
where exists (select 1 from public.courses c where c.owner_id = p.id);
update public.profiles set role = 'dono'
where id = (
  select p.id from public.profiles p
  order by exists (select 1 from public.courses c where c.owner_id = p.id) desc, p.created_at, p.id
  limit 1
)
and not exists (select 1 from public.profiles where role = 'dono');

-- A primeira conta criada na instalação é a do dono (o painel curso-on cria
-- essa conta logo depois de instalar). As outras nascem como aluno.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    case when exists (select 1 from public.profiles where role = 'dono') then 'aluno' else 'dono' end
  );
  return new;
end;
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('professor', 'dono')
  );
$$;
revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to anon, authenticated;

-- O dono promove ou rebaixa outras contas (aluno <-> professor). O papel de
-- dono não muda por aqui, e ninguém mexe no próprio papel.
create or replace function public.set_member_role(p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'dono') then
    raise exception 'only_owner' using errcode = '42501';
  end if;
  if p_role not in ('aluno', 'professor') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  if p_user = auth.uid() then
    raise exception 'cannot_change_self' using errcode = '42501';
  end if;
  update public.profiles set role = p_role where id = p_user and role <> 'dono';
  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.set_member_role(uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, text) to authenticated;

-- O dono acha uma conta pelo e-mail para promover (o e-mail fica em auth.users).
create or replace function public.find_member(p_email text)
returns table (id uuid, full_name text, role text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'dono') then
    raise exception 'only_owner' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.role
    from auth.users u join public.profiles p on p.id = u.id
    where lower(u.email) = lower(btrim(p_email));
end;
$$;
revoke all on function public.find_member(text) from public, anon;
grant execute on function public.find_member(text) to authenticated;

-- Equipe da instalação (para a tela de professores do dono).
create or replace function public.list_staff()
returns table (id uuid, full_name text, role text, email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'dono') then
    raise exception 'only_owner' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.role, u.email::text
    from public.profiles p join auth.users u on u.id = p.id
    where p.role in ('professor', 'dono')
    order by p.role = 'dono' desc, p.created_at;
end;
$$;
revoke all on function public.list_staff() from public, anon;
grant execute on function public.list_staff() to authenticated;

-- Só a equipe cria cursos.
drop policy if exists "courses: create as owner" on public.courses;
create policy "courses: staff creates as owner" on public.courses
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.is_staff());

-- ---------------------------------------------------------------- Preço obrigatório

-- Curso grátis que já estava publicado volta para rascunho até ganhar preço.
-- Quem já estava matriculado continua com acesso (a matrícula vira 'manual').
update public.courses set status = 'draft' where status = 'published' and price_cents < 500;

create or replace function public.require_course_price()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and new.price_cents < 500 then
    raise exception 'price_required' using
      errcode = '23514',
      hint = 'Todo curso publicado precisa de preço, a partir de R$ 5,00.';
  end if;
  return new;
end;
$$;

drop trigger if exists courses_require_price on public.courses;
create trigger courses_require_price before insert or update of status, price_cents on public.courses
  for each row execute function public.require_course_price();

-- ---------------------------------------------------------------- Sem matrícula grátis

drop policy if exists "enrollments: self-enroll in published free course" on public.enrollments;
drop policy if exists "enrollments: self-enroll in published course" on public.enrollments;
drop function if exists public.enroll_free(uuid);

update public.enrollments set source = 'manual' where source = 'free';
alter table public.enrollments drop constraint if exists enrollments_source_check;
alter table public.enrollments
  add constraint enrollments_source_check check (source in ('manual', 'stripe'));

-- O dono do curso libera o acesso de um aluno à mão (bolsa, cortesia, aluno
-- da escola física). O aluno precisa já ter conta.
create or replace function public.grant_access(p_course uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
begin
  if not public.is_course_owner(p_course) then
    raise exception 'not_course_owner' using errcode = '42501';
  end if;
  select u.id into v_student from auth.users u where lower(u.email) = lower(btrim(p_email));
  if v_student is null then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;
  insert into public.enrollments (user_id, course_id, source)
  values (v_student, p_course, 'manual')
  on conflict (user_id, course_id) do nothing;
  return v_student;
end;
$$;
revoke all on function public.grant_access(uuid, text) from public, anon;
grant execute on function public.grant_access(uuid, text) to authenticated;

-- O dono do curso tira um acesso que ele mesmo liberou. Compra pela Stripe só
-- sai com reembolso (webhook). O progresso do aluno fica guardado.
create or replace function public.revoke_access(p_course uuid, p_student uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_course_owner(p_course) then
    raise exception 'not_course_owner' using errcode = '42501';
  end if;
  delete from public.enrollments
  where course_id = p_course and user_id = p_student and source = 'manual';
  if not found then
    raise exception 'not_manual_access' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.revoke_access(uuid, uuid) from public, anon;
grant execute on function public.revoke_access(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- Redação

-- Tema aberto só aparece para quem está matriculado (e para o dono do curso).
drop policy if exists "essay_themes: read open or own" on public.essay_themes;
create policy "essay_themes: enrolled or owner" on public.essay_themes
  for select to authenticated
  using (
    (is_open and public.is_course_published(course_id) and public.is_enrolled(course_id))
    or public.is_course_owner(course_id)
  );

-- Enviar redação exige matrícula; enviar nunca matricula ninguém.
create or replace function public.submit_essay(
  p_theme uuid,
  p_title text,
  p_body text,
  p_file_path text,
  p_file_type text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_course uuid;
  v_id uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_path text := nullif(btrim(coalesce(p_file_path, '')), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select t.course_id into v_course
  from public.essay_themes t
  join public.courses c on c.id = t.course_id
  where t.id = p_theme and t.is_open and c.status = 'published';
  if v_course is null then
    raise exception 'theme_not_available' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.enrollments e where e.user_id = v_uid and e.course_id = v_course
  ) and not public.is_course_owner(v_course) then
    raise exception 'not_enrolled' using errcode = '42501';
  end if;

  if v_body is null and v_path is null then
    raise exception 'empty_essay' using errcode = '22023';
  end if;
  -- O arquivo precisa estar na pasta do próprio aluno.
  if v_path is not null and split_part(v_path, '/', 1) <> v_uid::text then
    raise exception 'invalid_file' using errcode = '42501';
  end if;

  -- Uma redação por vez em cada tema, até ela ser corrigida.
  if exists (
    select 1 from public.essays e
    where e.student_id = v_uid and e.theme_id = p_theme and e.status <> 'corrigida'
  ) then
    raise exception 'essay_pending' using errcode = '23505';
  end if;

  insert into public.essays (theme_id, course_id, student_id, title, body, file_path, file_type)
  values (
    p_theme, v_course, v_uid, left(btrim(coalesce(p_title, '')), 150), v_body, v_path,
    case when v_path is null then null else p_file_type end
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.submit_essay(uuid, text, text, text, text) from public, anon;
grant execute on function public.submit_essay(uuid, text, text, text, text) to authenticated;
