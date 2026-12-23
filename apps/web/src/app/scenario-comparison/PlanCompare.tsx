"use client";
import { Card } from "@atlas/ui";
import { LabRunner } from "@/components/Lab";
import { useUrlState } from "@/lib/urlstate";

const PLANS = [["accessible-channels", "An online channel closes", "People move to a phone line and a counter."], ["learning-continuity", "A school building closes", "Lessons move while some students lack a connection."], ["service-network", "A shared service stops", "Work that depends on it stops too."]] as const;
export function PlanCompare() {
  const [s, set] = useUrlState<{ event: string }>({ event: "accessible-channels" });
  const slug = PLANS.find((p) => p[0] === s.event)?.[0] ?? "accessible-channels";
  return (
    <div className="space-y-5">
      <Card className="no-print"><fieldset><legend className="mb-2 text-sm font-semibold">What happens</legend><div className="grid gap-2 md:grid-cols-3">{PLANS.map(([k, l, h]) => <label key={k} className={`flex cursor-pointer gap-2.5 rounded-md border p-3 text-sm ${slug === k ? "border-accent bg-accent-soft" : "border-line"}`}><input type="radio" name="event" className="mt-1" checked={slug === k} onChange={() => set({ event: k })} /><span><span className="font-medium">{l}</span><span className="block text-xs text-muted">{h}</span></span></label>)}</div></fieldset></Card>
      <LabRunner slug={slug} names={["Plan A", "Plan B"]} />
    </div>
  );
}
