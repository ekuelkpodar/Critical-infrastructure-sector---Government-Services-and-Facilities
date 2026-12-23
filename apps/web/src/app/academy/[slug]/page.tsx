import { notFound } from "next/navigation";
import { Badge, Card, SourceList } from "@atlas/ui";
import { Item, RelatedPanel, ReviewBadge, detailMetadata, getDetail } from "@/components/content";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { CoursePlayer } from "./CoursePlayer";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P) { return detailMetadata("learning_courses", (await params).slug); }
export default async function Page({ params }: P) {
  const { slug } = await params;
  const d = await getDetail("learning_courses", slug);
  if (!d) notFound();
  return (
    <article>
      <PageHeader title={d.name} description={d.summary} crumbs={crumbsFor("/academy", d.name)} badges={<><Badge tone="accent">{d.category}</Badge><Badge>{String(d.details.reading_time ?? "")}</Badge><Badge>{d.modules.length} lessons</Badge><Badge>{d.quiz.length} quiz questions</Badge><ReviewBadge state={d.review_state} /></>} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <CoursePlayer slug={d.slug} name={d.name} modules={d.modules} quiz={d.quiz} />
          {(["worked_example", "guided_activity"] as const).map((k) => { const v = d.details[k] as string | string[] | undefined; if (!v?.length) return null; return <Card key={k} id={k.replace("_", "-")}><h2 className="text-lg font-semibold">{k === "worked_example" ? "Worked example" : "Try it"}</h2>{Array.isArray(v) ? <ol className="mt-2 max-w-[72ch] list-decimal space-y-1.5 pl-5">{v.map((x) => <li key={x}><Item x={x} /></li>)}</ol> : <p className="mt-2 max-w-[72ch]">{v}</p>}</Card>; })}
          <RelatedPanel related={d.related} graphKey={d.key} />
        </div>
        <aside className="space-y-4">
          {(d.details.objectives as string[] | undefined)?.length ? <Card><h2 className="mb-2 text-base font-semibold">You will learn to</h2><ul className="list-disc space-y-1 pl-5 text-sm">{(d.details.objectives as string[]).map((o) => <li key={o}>{o}</li>)}</ul></Card> : null}
          <Card><SourceList sources={d.sources} title="Sources and further reading" /><p className="mt-3 text-xs text-muted">Original text for self-study. The links are references for further reading: the text has not yet been checked line by line against them.</p></Card>
        </aside>
      </div>
    </article>
  );
}
