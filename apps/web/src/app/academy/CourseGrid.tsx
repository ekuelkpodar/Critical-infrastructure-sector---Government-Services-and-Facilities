"use client";
import { useEffect } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Badge, cx } from "@atlas/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { useApp } from "@/components/Providers";
import { apiGet, useLocal } from "@/lib/client";

export type Progress = Record<string, { lessons: string[]; quiz?: { correct: number; total: number; passed: boolean; at: string } }>;
export const PROGRESS_KEY = "atlas.progress";
type Course = { slug: string; name: string; summary: string; route: string; category: string; level: string; lessons: number; questions: number };
const TRACKS: [string, string][] = [["Civic structure", "Who governs, who owns a service and why levels are not a ladder"], ["Public institutions", "Schools, elections, heritage and the places behind them"], ["Public money", "Budgets, purchasing, grants and reports"], ["Data literacy", "Denominators, scope, revisions and uncertainty"], ["Digital trust", "Identity, privacy, records and AI"], ["Resilience", "Keeping services going and testing recovery"]];

export function CourseGrid({ courses }: { courses: Course[] }) {
  const [progress, setProgress, ready] = useLocal<Progress>(PROGRESS_KEY, {});
  const { me } = useApp();
  const signed = !!me?.authenticated;
  // Signed-in readers continue where they left off: the saved copy is merged with this browser, never replaced by less.
  useEffect(() => {
    if (!ready || !signed) return;
    apiGet<{ items: { course: string; lessons: string[]; best_correct: number | null; total: number | null }[] }>("/me/progress").then((r) => setProgress((p) => {
      const out = { ...p };
      for (const x of r.items) { const mine = out[x.course]; const passed = !!x.total && x.best_correct! / x.total >= 0.7; out[x.course] = { lessons: Array.from(new Set([...(mine?.lessons ?? []), ...x.lessons])), quiz: mine?.quiz?.passed || !x.total ? mine?.quiz : { correct: x.best_correct!, total: x.total, passed, at: "" } }; }
      return out;
    })).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, signed]);
  const done = courses.filter((c) => progress[c.slug]?.quiz?.passed).length;
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-line bg-surface p-4">
        <div className="min-w-48 flex-1">
          <p className="text-sm font-medium">Your progress: {ready ? done : "…"} of {courses.length} courses completed</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={courses.length} aria-valuenow={done} aria-label="Courses completed"><div className="h-full rounded-full bg-positive" style={{ width: `${(done / Math.max(1, courses.length)) * 100}%` }} /></div>
        </div>
        {Object.keys(progress).length > 0 && <ConfirmButton confirmLabel="Clear all progress" onConfirm={() => setProgress({})}>Clear my progress</ConfirmButton>}
      </div>
      {TRACKS.map(([key, hint]) => {
        const cs = courses.filter((c) => c.category === key);
        if (!cs.length) return null;
        return (
          <section key={key} aria-labelledby={`track-${key.toLowerCase().replace(" ", "-")}`}>
            <h2 id={`track-${key.toLowerCase().replace(" ", "-")}`} className="text-lg font-semibold">{key} <span className="ml-2 text-sm font-normal text-muted">{hint}</span></h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {cs.map((c) => {
                const p = progress[c.slug]; const read = p?.lessons.length ?? 0; const passed = !!p?.quiz?.passed;
                return (
                  <li key={c.slug}>
                    <Link href={c.route} className={cx("group flex h-full flex-col rounded-lg border bg-surface p-4 hover:border-accent", passed ? "border-positive" : "border-line")}>
                      <span className="flex items-start gap-2"><span className="font-semibold group-hover:text-accent">{c.name}</span>{passed && <CheckCircle2 size={16} aria-label="Completed" className="ml-auto mt-0.5 shrink-0 text-positive" />}</span>
                      <span className="mt-1 line-clamp-3 text-sm text-muted">{c.summary}</span>
                      <span className="mt-auto flex flex-wrap gap-1.5 pt-3"><Badge>{c.level[0].toUpperCase() + c.level.slice(1)}</Badge><Badge>{c.lessons} lessons</Badge><Badge>{c.questions} questions</Badge>{ready && read > 0 && !passed && <Badge tone="accent">{read} of {c.lessons} read</Badge>}{passed && <Badge tone="positive">Completed {p!.quiz!.correct}/{p!.quiz!.total}</Badge>}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
