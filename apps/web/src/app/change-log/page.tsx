import type { Metadata } from "next";
import { Badge, Card, EmptyState, humanize } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Change log", description: "Every dataset load, approval, retraction and restoration." };
const state = (s: string | null) => (s === null ? "new" : s === "validated" ? "pending editorial review" : s);
export default async function Page() {
  const d = await api<any>("/changes");
  return <div><PageHeader title="Change log" crumbs={crumbsFor("/change-log")} description="Every load, approval, retraction and restoration, newest first. Entries are added and never edited." />
    <Card>{d.items.length === 0 ? <EmptyState title="No changes yet" /> : <ol className="divide-y divide-line">{d.items.map((x: any) => <li key={x.id} className="py-3 text-sm"><p className="flex flex-wrap items-center gap-2"><time className="num text-muted" dateTime={x.at}>{x.at.slice(0, 16).replace("T", " ")} UTC</time><Badge tone={/retract|archiv|roll/.test(x.action) ? "caution" : "accent"}>{humanize(x.action)}</Badge><span className="break-all font-medium">{x.record}</span></p><p className="mt-1 text-muted">{humanize(x.record_type)}: {state(x.from)} to {state(x.to)}. {x.reason}</p></li>)}</ol>}</Card></div>;
}
