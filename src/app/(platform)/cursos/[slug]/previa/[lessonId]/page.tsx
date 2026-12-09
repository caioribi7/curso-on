import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LessonBody } from "@/components/math/lesson-body";
import { ButtonLink } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/dal";
import { getCourseBySlug, getCourseOutline, isEnrolled } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { courseThemeVars, formatPrice, toEmbedUrl } from "@/lib/utils";

export const metadata: Metadata = { title: "Aula de prévia" };

/**
 * Free preview lesson: the course's shop window. Open to any visitor, no
 * account needed (RLS only releases lesson_contents of preview lessons).
 */
export default async function PreviewLessonPage({ params }: PageProps<"/cursos/[slug]/previa/[lessonId]">) {
  const { slug, lessonId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(lessonId)) notFound();
  const course = await getCourseBySlug(slug);
  if (!course || course.status !== "published") notFound();

  const [user, outline, enrolled] = await Promise.all([getCurrentUser(), getCourseOutline(course.id), isEnrolled(course.id)]);
  // Students who bought the course watch it in their area, with XP and progress.
  if (enrolled || user?.id === course.owner_id) redirect(`/app/cursos/${slug}/aulas/${lessonId}`);

  const lessons = outline.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleTitle: m.title })));
  const lesson = lessons.find((l) => l.id === lessonId);
  if (!lesson?.is_preview) notFound();
  const others = lessons.filter((l) => l.is_preview && l.id !== lesson.id);

  const supabase = await createClient();
  const { data: content } = await supabase.from("lesson_contents").select("body, video_url").eq("lesson_id", lesson.id).maybeSingle();
  const embed = toEmbedUrl(content?.video_url);
  const buyHref = user ? `/cursos/${slug}` : `/cadastro?next=${encodeURIComponent(`/cursos/${slug}`)}`;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6" style={courseThemeVars(course.theme_color)}>
      <header className="flex flex-col gap-3">
        <Link href={`/cursos/${slug}`} className="font-display text-sm font-bold text-muted hover:text-ink">
          ← {course.title}
        </Link>
        <p className="flex items-center gap-2 font-display text-sm font-extrabold uppercase tracking-wide text-course">
          <span className="rounded-full bg-mint-soft px-2.5 py-0.5 text-xs text-mint-dark">Prévia grátis</span>
          {lesson.moduleTitle}
        </p>
        <h1 className="text-[36px] font-black leading-tight tracking-[-0.02em]">{lesson.title}</h1>
      </header>

      {embed ? (
        <div className="aspect-video overflow-hidden rounded-card bg-ink">
          <iframe
            src={embed}
            title={lesson.title}
            className="size-full"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            loading="lazy"
          />
        </div>
      ) : null}

      <article className="rounded-card border border-line bg-surface p-6 sm:p-10">
        {content?.body ? (
          <LessonBody body={content.body} />
        ) : (
          <p className="text-muted">{embed ? lesson.summary || "Assista ao vídeo acima." : "O conteúdo desta aula ainda não foi publicado."}</p>
        )}
      </article>

      <section className="flex flex-col gap-4 rounded-card bg-course p-6 text-white shadow-[0_6px_0_var(--course-primary-dark)] sm:flex-row sm:items-center sm:p-8">
        <div className="flex-1">
          <h2 className="text-2xl font-black">Gostou? O curso tem {lessons.length} aulas.</h2>
          <p className="text-white/85">Compre para liberar todas, com questões, XP e ranking da turma.</p>
        </div>
        <ButtonLink href={buyHref} variant="secondary" size="lg">
          Comprar por {formatPrice(course.price_cents, course.currency)}
        </ButtonLink>
      </section>

      {others.length ? (
        <nav aria-label="Outras prévias" className="flex flex-col gap-2">
          <h2 className="font-display text-sm font-extrabold uppercase tracking-wide text-muted">Outras aulas abertas</h2>
          {others.map((l) => (
            <Link key={l.id} href={`/cursos/${slug}/previa/${l.id}`} className="rounded-inner border border-line bg-surface px-4 py-3 font-semibold hover:border-course">
              {l.title}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
