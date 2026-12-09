"use client";

import { useActionState, useState, type FormEvent } from "react";
import { LessonBody } from "@/components/math/lesson-body";
import { MathText } from "@/components/math/math-text";
import { Field, FormMessage, Input, Select, Textarea } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState, Lesson, LessonContent, Module } from "@/lib/types";
import { cn } from "@/lib/utils";
import { createQuestion, deleteCourse, grantAccess, setCourseStatus, updateLesson } from "./actions";

const LETTERS = ["A", "B", "C", "D", "E"];
const EMPTY_DRAFT = { statement: "", options: LETTERS.map(() => ""), explanation: "" };

export function QuestionForm({ courseId, modules }: { courseId: string; modules: Pick<Module, "id" | "title">[] }) {
  const [state, action] = useActionState<ActionState, FormData>(createQuestion, {});
  const [correct, setCorrect] = useState(0);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [seen, setSeen] = useState(state);
  const err = (k: string) => state.fieldErrors?.[k]?.[0];

  // React 19 resets uncontrolled inputs after a form action completes, so the
  // preview resets with them when the question is saved.
  if (state !== seen) {
    setSeen(state);
    if (state.ok) setDraft(EMPTY_DRAFT);
  }
  const readDraft = (e: FormEvent<HTMLFormElement>) => {
    const f = new FormData(e.currentTarget);
    setDraft({
      statement: String(f.get("statement") ?? ""),
      options: LETTERS.map((_, i) => String(f.get(`option_${i}`) ?? "")),
      explanation: String(f.get("explanation") ?? ""),
    });
  };
  const hasDraft = draft.statement.trim() || draft.options.some((o) => o.trim());

  return (
    <form
      action={action}
      onInput={readDraft}
      className="flex flex-col gap-5 rounded-card border border-line bg-surface p-card"
    >
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="correct" value={correct} />
      <h3 className="text-xl font-black">Nova questão</h3>

      <Field label="Enunciado" htmlFor="statement" error={err("statement")} hint="Fórmulas em LaTeX: $x^2$ no meio do texto, $$\frac{a}{b}$$ em destaque.">
        <Textarea id="statement" name="statement" rows={3} required placeholder="Quanto é $\frac{3}{4}$ de 20?" />
      </Field>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-display text-sm font-bold">Alternativas — clique na letra para marcar a correta</legend>
        {LETTERS.map((letter, i) => (
          <div key={letter} className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCorrect(i)}
              aria-pressed={correct === i}
              aria-label={`Marcar ${letter} como correta`}
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-inner border-2 font-display font-black active:scale-90",
                correct === i ? "border-mint bg-mint text-white" : "border-line-strong bg-surface text-muted hover:border-mint",
              )}
            >
              {letter}
            </button>
            <Input name={`option_${i}`} placeholder={i < 2 ? "Obrigatória" : "Opcional"} required={i < 2} maxLength={1000} />
          </div>
        ))}
        {err("options") || err("correct") ? <p className="text-sm font-semibold text-coral">{err("options") ?? err("correct")}</p> : null}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Dificuldade" htmlFor="difficulty" hint="Fácil 5 XP · Média 10 XP · Difícil 20 XP">
          <Select id="difficulty" name="difficulty" defaultValue="medium">
            <option value="easy">Fácil</option>
            <option value="medium">Média</option>
            <option value="hard">Difícil</option>
          </Select>
        </Field>
        <Field label="Módulo (opcional)" htmlFor="moduleId">
          <Select id="moduleId" name="moduleId" defaultValue="">
            <option value="">Curso inteiro</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Explicação da resposta" htmlFor="explanation" hint="Aparece para o aluno depois que ele responde.">
        <Textarea id="explanation" name="explanation" rows={2} />
      </Field>

      {hasDraft ? (
        <section aria-label="Pré-visualização" className="anim-in flex flex-col gap-3 rounded-panel bg-canvas p-panel">
          <p className="px-2 pt-1 font-display text-xs font-extrabold uppercase tracking-wide text-muted">Pré-visualização</p>
          <p className="whitespace-pre-line px-2 font-display text-lg font-black leading-snug">
            <MathText text={draft.statement} />
          </p>
          <ul className="flex flex-col gap-1.5">
            {draft.options.map((o, i) =>
              o.trim() ? (
                <li key={i} className={cn("flex items-center gap-3 rounded-inner bg-surface px-3 py-2 text-sm", correct === i && "ring-2 ring-mint ring-inset")}>
                  <span className="font-display font-black text-muted">{LETTERS[i]}</span>
                  <span className="min-w-0">
                    <MathText text={o} />
                  </span>
                </li>
              ) : null,
            )}
          </ul>
          {draft.explanation.trim() ? (
            <p className="whitespace-pre-line px-2 pb-1 text-sm text-muted">
              <MathText text={draft.explanation} />
            </p>
          ) : null}
        </section>
      ) : null}

      <FormMessage state={state} />
      <div>
        <SubmitButton pendingText="Salvando…">Adicionar questão</SubmitButton>
      </div>
    </form>
  );
}

/** Owner grants a course by e-mail: scholarships, gifts, students of the physical school. */
export function GrantAccessForm({ courseId }: { courseId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(grantAccess, {});
  return (
    <form action={action} className="flex flex-col gap-3 rounded-card border border-line bg-surface p-card">
      <input type="hidden" name="courseId" value={courseId} />
      <h2 className="text-xl font-black">Liberar acesso</h2>
      <p className="text-sm text-muted">Para bolsa, cortesia ou aluno da sua escola. A pessoa precisa ter conta; o acesso sai sem cobrança.</p>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-64 flex-1">
          <Field label="E-mail do aluno" htmlFor="grant-email" error={state.fieldErrors?.email?.[0]}>
            <Input id="grant-email" name="email" type="email" required autoComplete="off" placeholder="aluno@email.com" />
          </Field>
        </div>
        <SubmitButton className="mt-7" pendingText="Liberando…">Liberar</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

export function StatusForm({ courseId, status }: { courseId: string; status: "draft" | "published" }) {
  const [state, action] = useActionState<ActionState, FormData>(setCourseStatus, {});
  const next = status === "published" ? "draft" : "published";
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="status" value={next} />
      <FormMessage state={state} />
      <div>
        <SubmitButton variant={status === "published" ? "secondary" : "primary"} pendingText="Atualizando…">
          {status === "published" ? "Voltar para rascunho" : "Publicar curso"}
        </SubmitButton>
      </div>
    </form>
  );
}

export function DeleteCourseForm({ courseId }: { courseId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(deleteCourse, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="courseId" value={courseId} />
      <Field label='Digite "EXCLUIR" para confirmar' htmlFor="confirm">
        <Input id="confirm" name="confirm" autoComplete="off" className="max-w-xs" />
      </Field>
      <FormMessage state={state} />
      <div>
        <SubmitButton variant="danger" pendingText="Excluindo…">
          Excluir curso para sempre
        </SubmitButton>
      </div>
    </form>
  );
}

export function LessonForm({ lesson, content }: { lesson: Lesson; content: LessonContent | null }) {
  const [state, action] = useActionState<ActionState, FormData>(updateLesson, {});
  const [body, setBody] = useState(content?.body ?? "");
  const err = (k: string) => state.fieldErrors?.[k]?.[0];
  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="courseId" value={lesson.course_id} />
      <input type="hidden" name="lessonId" value={lesson.id} />
      <Field label="Título da aula" htmlFor="title" error={err("title")}>
        <Input id="title" name="title" required maxLength={160} defaultValue={lesson.title} />
      </Field>
      <Field label="Resumo" htmlFor="summary" hint="Uma linha que aparece na trilha do curso.">
        <Input id="summary" name="summary" maxLength={500} defaultValue={lesson.summary} />
      </Field>
      <Field label="Vídeo (YouTube ou Vimeo)" htmlFor="videoUrl" error={err("videoUrl")} hint="Opcional. Ex.: https://youtu.be/…">
        <Input id="videoUrl" name="videoUrl" type="url" maxLength={500} defaultValue={content?.video_url ?? ""} placeholder="https://" />
      </Field>
      <div className="grid gap-4 xl:grid-cols-2">
        <Field
          label="Conteúdo da aula"
          htmlFor="body"
          hint="Texto simples. Linhas em branco separam parágrafos; linhas começando com # viram títulos. Fórmulas: $x^2$ ou $$\sqrt{2}$$."
        >
          <Textarea
            id="body"
            name="body"
            rows={14}
            maxLength={50000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="font-mono text-sm"
          />
        </Field>
        <section aria-label="Pré-visualização da aula" className="flex min-w-0 flex-col gap-2">
          <p className="font-display text-sm font-bold">Pré-visualização</p>
          <div className="max-h-[520px] min-h-28 overflow-y-auto rounded-inner border-[1.5px] border-dashed border-line-strong bg-surface px-4 py-3">
            {body.trim() ? <LessonBody body={body} /> : <p className="text-subtle">O texto da aula aparece aqui como o aluno vai ver.</p>}
          </div>
        </section>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Duração (min)" htmlFor="duration" error={err("duration")}>
          <Input id="duration" name="duration" type="number" min={0} max={600} defaultValue={lesson.duration_minutes} />
        </Field>
        <Field label="XP ao concluir" htmlFor="xpReward" error={err("xpReward")}>
          <Input id="xpReward" name="xpReward" type="number" min={0} max={500} defaultValue={lesson.xp_reward} />
        </Field>
        <label className="flex items-center gap-3 self-end rounded-inner border border-line bg-surface px-4 py-3.5 text-sm font-semibold">
          <input type="checkbox" name="isPreview" defaultChecked={lesson.is_preview} className="size-5 accent-[var(--course-primary)]" />
          Prévia grátis (abre para qualquer visitante, sem conta)
        </label>
      </div>
      <FormMessage state={state} />
      <div>
        <SubmitButton pendingText="Salvando…">Salvar aula</SubmitButton>
      </div>
    </form>
  );
}
