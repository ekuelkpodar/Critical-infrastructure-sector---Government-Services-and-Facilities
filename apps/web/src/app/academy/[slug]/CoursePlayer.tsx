"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, XCircle } from "lucide-react";
import { Button, Card, cx } from "@atlas/ui";
import { useApp } from "@/components/Providers";
import { apiSend, useLocal } from "@/lib/client";
import { PROGRESS_KEY, type Progress } from "../CourseGrid";

type Lesson = { slug: string; title: string; body: string[]; key_terms: { term: string; definition: string }[]; see_also: string[] };
type Q = { id: number; question: string; options: string[] };
type Check = { correct: number; total: number; passed: boolean; results: { id: number; chosen: number | null; correct: boolean; answer_index: number; explanation: string | null }[] };

export function CoursePlayer({ slug, name, modules, quiz }: { slug: string; name: string; modules: Lesson[]; quiz: Q[] }) {
  const [progress, setProgress, ready] = useLocal<Progress>(PROGRESS_KEY, {});
  const mine = progress[slug] ?? { lessons: [] };
  const [step, setStep] = useState(0);                       // 0..modules.length-1 = lessons, modules.length = quiz
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [check, setCheck] = useState<Check | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isQuiz = step === modules.length;
  const lesson = modules[step];
  const { me } = useApp();
  const signed = !!me?.authenticated;
  const save = (p: { lessons: string[]; quiz?: { correct: number; total: number } }) => { if (signed) apiSend("PUT", `/me/progress/${slug}`, { lessons: p.lessons, correct: p.quiz?.correct ?? null, total: p.quiz?.total ?? null }).catch(() => {}); };
  const markRead = (s: string) => setProgress((p) => ({ ...p, [slug]: { ...(p[slug] ?? { lessons: [] }), lessons: Array.from(new Set([...(p[slug]?.lessons ?? []), s])) } }));
  const go = (n: number) => { if (!isQuiz && lesson) { markRead(lesson.slug); save({ lessons: Array.from(new Set([...mine.lessons, lesson.slug])), quiz: mine.quiz }); } setStep(n); document.getElementById("course-top")?.scrollIntoView({ block: "start" }); };

  async function submit() {
    setBusy(true); setError(null);
    try {
      const r = await apiSend<Check>("POST", `/courses/${slug}/check`, answers);
      setCheck(r); save({ lessons: mine.lessons, quiz: r });
      setProgress((p) => ({ ...p, [slug]: { lessons: p[slug]?.lessons ?? [], quiz: { correct: r.correct, total: r.total, passed: r.passed || !!p[slug]?.quiz?.passed, at: new Date().toISOString() } } }));
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <div id="course-top" className="scroll-mt-20 space-y-4">
      <nav aria-label="Course contents" className="no-print">
        <ol className="flex flex-wrap gap-1.5">
          {modules.map((m, i) => { const read = ready && mine.lessons.includes(m.slug); return (
            <li key={m.slug}><button type="button" aria-current={step === i ? "step" : undefined} onClick={() => go(i)} className={cx("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm", step === i ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg")}>
              {read ? <CheckCircle2 size={14} aria-label="Read" /> : <Circle size={14} aria-hidden />}{i + 1}. {m.title}</button></li>); })}
          {quiz.length > 0 && <li><button type="button" aria-current={isQuiz ? "step" : undefined} onClick={() => go(modules.length)} className={cx("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm", isQuiz ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg")}>
            {ready && mine.quiz?.passed ? <CheckCircle2 size={14} aria-label="Passed" /> : <Circle size={14} aria-hidden />}Quiz</button></li>}
        </ol>
      </nav>

      {!isQuiz && lesson && (
        <Card>
          <p className="text-xs font-medium text-muted">Lesson {step + 1} of {modules.length}</p>
          <h2 className="mt-0.5 text-xl font-semibold">{lesson.title}</h2>
          <div className="mt-3 max-w-[72ch] space-y-3 text-[0.97rem] leading-relaxed">{lesson.body.map((p, i) => <p key={i}>{p}</p>)}</div>
          {lesson.key_terms?.length > 0 && <div className="mt-5 rounded-lg bg-surface-2 p-4"><h3 className="text-sm font-semibold">Key terms</h3><dl className="mt-2 space-y-1.5 text-sm">{lesson.key_terms.map((t) => <div key={t.term}><dt className="inline font-medium">{t.term}: </dt><dd className="inline text-muted">{t.definition}</dd></div>)}</dl></div>}
          {lesson.see_also?.length > 0 && <p className="mt-4 text-sm">Explore in the Atlas: {lesson.see_also.map((h, i) => <span key={h}>{i > 0 && " · "}<Link className="link" href={h}>{h.replace(/^\//, "").replace(/[-/]/g, " ")}</Link></span>)}</p>}
          <div className="no-print mt-5 flex justify-between gap-2">
            <Button disabled={step === 0} onClick={() => go(step - 1)}>Previous</Button>
            <Button variant="primary" disabled={step === modules.length - 1 && !quiz.length} onClick={() => go(step + 1)}>{step < modules.length - 1 ? "Mark as read and continue" : quiz.length ? "Mark as read and take the quiz" : "Mark as read"}</Button>
          </div>
        </Card>
      )}

      {isQuiz && (
        <Card>
          <h2 className="text-xl font-semibold">Check your understanding</h2>
          <p className="mt-1 text-sm text-muted">{quiz.length} questions. 70% or more completes the course. You can retry as often as you like; only your result is saved.</p>
          <form className="mt-4 space-y-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            {quiz.map((q, n) => {
              const res = check?.results.find((r) => r.id === q.id);
              return (
                <fieldset key={q.id} className="rounded-lg border border-line p-4">
                  <legend className="px-1 text-[0.97rem] font-medium">{n + 1}. {q.question}</legend>
                  <div className="mt-2 space-y-1.5">
                    {q.options.map((opt, i) => {
                      const chosen = answers[String(q.id)] === i; const right = res && res.answer_index === i; const wrong = res && chosen && !res.correct;
                      return (
                        <label key={i} className={cx("flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-sm", right ? "border-positive bg-positive-soft" : wrong ? "border-danger bg-danger-soft" : chosen ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2")}>
                          <input type="radio" className="mt-1" name={`q-${q.id}`} checked={chosen} disabled={!!check} onChange={() => setAnswers((a) => ({ ...a, [String(q.id)]: i }))} />
                          <span className="flex-1">{opt}</span>
                          {right && <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-positive" aria-label="Correct answer" />}{wrong && <XCircle size={16} className="mt-0.5 shrink-0 text-danger" aria-label="Your answer, incorrect" />}
                        </label>
                      );
                    })}
                  </div>
                  {res?.explanation && <p className="mt-2 text-sm text-muted"><span className="font-medium text-fg">{res.correct ? "Correct. " : "Not quite. "}</span>{res.explanation}</p>}
                </fieldset>
              );
            })}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            {!check ? <Button type="submit" variant="primary" disabled={busy || Object.keys(answers).length < quiz.length}>{busy ? "Checking…" : Object.keys(answers).length < quiz.length ? `Answer all ${quiz.length} questions to submit` : "Submit answers"}</Button> : (
              <div role="status" className={cx("rounded-lg p-4", check.passed ? "bg-positive-soft" : "bg-caution-soft")}>
                <p className="text-lg font-semibold">{check.correct} of {check.total} correct. {check.passed ? "Course completed." : "Not yet at 70%."}</p>
                <p className="mt-1 text-sm">{check.passed ? `You have completed “${name}”. This is a record of self-study, not a certificate or a professional qualification.` : "Review the explanations above, reread a lesson if it helps, and try again."}</p>
                <div className="no-print mt-3 flex flex-wrap gap-2"><Button onClick={() => { setCheck(null); setAnswers({}); }}>Try again</Button><Link href="/academy" className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium">Back to all courses</Link>{check.passed && <Button onClick={() => window.print()}>Print summary</Button>}</div>
              </div>
            )}
          </form>
        </Card>
      )}
    </div>
  );
}
