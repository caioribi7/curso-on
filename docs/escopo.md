# Escopo do Curso On

> Decidido em 22/11/2026 e implementado no mesmo dia (migration
> `20261125000000_criadores_vendem.sql`). Este documento manda sobre o README
> e o resto da documentação.

## Em uma frase

O Curso On é a plataforma open source para **quem cria e vende cursos
preparatórios para o ENEM**. O criador instala a plataforma dele, monta os
cursos e vende. O aluno paga para estudar.

## Para quem é

| Quem | O que faz | Paga? |
|---|---|---|
| **Criador** (professor, cursinho, escola) | Instala o Curso On, monta cursos no Estúdio, põe preço, corrige redações, acompanha alunos e vendas. | Não. O software é grátis (MIT) e o dinheiro das vendas vai 100% para a Stripe dele. |
| **Equipe do criador** (outros professores) | Ajuda a montar cursos e corrigir redações na mesma instalação. | Não. |
| **Aluno** | Compra um curso, estuda, responde questões, faz simulados, envia redações, ganha XP e conquistas. | **Sim.** Só estuda o que comprou. |

A plataforma é **de quem ensina**. O aluno não usa o Curso On de graça: ele
entra para comprar e estudar o curso de alguém.

## Regras do negócio

1. **Uma instalação = uma escola.** Cada criador roda o seu Curso On (o
   painel `curso-on` instala tudo). Não é um marketplace: não existe site
   central, repasse nem taxa da plataforma.
2. **Todo curso publicado tem preço.** Não existe curso grátis. Preço mínimo
   de R$ 5,00 (o mínimo da Stripe é menor, mas abaixo disso a taxa come a
   venda).
3. **Publicar exige a Stripe ligada.** Sem Stripe configurada, o curso fica
   em rascunho: não dá para publicar algo que ninguém consegue comprar.
4. **Prévia grátis é a vitrine.** As aulas marcadas como prévia abrem para
   qualquer visitante, sem conta. O resto só depois da compra.
5. **Acesso só por compra ou por liberação do criador.** A matrícula nasce do
   webhook assinado da Stripe (`stripe`) ou do criador liberando à mão
   (`manual`, para bolsas, cortesias e alunos da escola física). Não existe
   matrícula `free`.
6. **Reembolso tira o acesso**; o progresso fica guardado.
7. **Só a equipe cria cursos.** Conta nova é de aluno. O dono da instalação
   (a primeira conta, criada pelo painel) promove outras contas a professor.
8. **Foco no ENEM.** Matérias e áreas do ENEM, redação nas 5 competências,
   simulados no ritmo da prova. Não é uma plataforma genérica de cursos.
9. **Os 26 cursos ENEM prontos viram modelos.** O criador importa um modelo
   para o Estúdio como **rascunho dele**, edita, põe preço e vende como curso
   dele.

## O que o aluno tem (dentro do que comprou)

Aulas (texto, vídeo, LaTeX), banco de questões com XP, simulados com tempo,
listas para imprimir, envio de redação, ranking da turma, nível, sequência,
meta diária e as 30 conquistas. Simulados, listas e redação só usam conteúdo
de cursos em que ele está matriculado.

## Fora do escopo

- Marketplace com vários criadores independentes, Stripe Connect e taxa da
  plataforma.
- Assinatura mensal ou pacote de cursos (pode entrar depois; hoje é compra
  avulsa por curso).
- Cursos de outros assuntos além do ENEM.
- Uso gratuito pelo aluno sem compra.

## Onde cada regra está no código

Feito em 22/11/2026, a partir do `main` em `a725027`.

### Banco (nova migration + testes em `supabase/tests/`)

| Hoje | Passa a ser |
|---|---|
| `courses.price_cents` com padrão 0; `0 = grátis` | Publicar exige `price_cents >= 500` (checagem no banco, ao mudar `status` para `published`) |
| `enroll_free()` matricula em curso publicado sem preço | Removida. Fonte `free` sai do `enrollments_source_check` (matrículas `free` antigas viram `manual`) |
| Qualquer conta cria curso no Estúdio | Coluna de papel no perfil (`aluno`, `professor`, `dono`); criar e editar curso exige `professor` ou `dono` |
| Sem função para o criador liberar aluno | `grant_access(curso, e-mail)` para o dono do curso, gravando `manual`; `revoke_access` tira só o acesso `manual` |
| Envio de redação matriculava em curso grátis | `submit_essay` exige matrícula e nunca matricula |
| Sem papéis: não havia como chamar professores | `set_member_role`, `find_member` e `list_staff`, só para o dono |
| Temas de redação abertos visíveis a qualquer logado | Visíveis só a matriculados e à equipe |

### Site (`src/`)

| Onde | Mudança |
|---|---|
| `app/page.tsx` (landing) | Vitrine da escola para o aluno: cursos para o ENEM, prévias e "Ver cursos". Some o "deixe seu curso grátis". Quem fala com o criador é o README (veja a nota abaixo) |
| `cursos/[slug]` (página do curso) | Botão sempre de compra; sem "Grátis". Prévias em destaque |
| `cursos/[slug]/previa/[aula]` | Página nova: aula de prévia aberta para qualquer visitante, com o botão de compra |
| `app/actions.ts` | Sai a chamada a `enroll_free` |
| `studio/course-form.tsx`, `studio/actions.ts` | Preço obrigatório (mínimo R$ 5,00); aviso para ligar a Stripe antes de publicar |
| `studio/cursos/[id]` | Aba Alunos ganha "Liberar acesso" (matrícula manual) |
| Navbar, início do aluno e cadastro | Estúdio só aparece (e só abre) para a equipe; "Criar conta grátis" vira "Criar conta" |
| `lib/utils.ts` (`formatPrice`) | Sem o caso "Grátis" |

### Painel `curso-on` (`cli/`)

| Hoje | Passa a ser |
|---|---|
| Stripe é "opcional" em Integrações | Stripe é passo obrigatório do **Configurar** para publicar |
| **Importar cursos ENEM** publica 26 cursos | **Modelos ENEM**: escolhe um ou mais e importa como rascunho do criador |
| Criar conta = conta de professor | Primeira conta vira `dono`; tela para promover professores |

### Documentação

README, `docs/primeiros-passos.md`, `docs/integracoes.md`, `CONTRIBUTING.md`
e a landing passam a contar a mesma história deste documento. Imagens do
README que mostram "Grátis" são refeitas.

### Nota: com quem a landing fala

Cada instalação é uma escola, e quem chega na página inicial dela é o aluno.
Como conta nova nasce aluno, um botão "Criar meu curso" na landing não
funcionaria para o visitante. Por isso a landing de cada instalação vende os
cursos da escola, e a conversa com o criador fica no README, no vídeo e no
painel `curso-on`.

### Migração de quem já tinha o Curso On

- Curso publicado sem preço (ou abaixo de R$ 5,00) volta para rascunho.
- Matrículas `free` viram `manual`: quem já estudava continua com acesso.
- Quem tinha curso vira `professor`; o primeiro deles vira `dono`.

### Ainda falta

- Refazer as imagens do README que mostram "Grátis" ou as medalhas antigas
  (perfil, catálogo).
