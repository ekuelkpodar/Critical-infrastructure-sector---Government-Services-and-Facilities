import type { Metadata } from "next";
import Link from "next/link";
import { Callout, Card, buttonClass } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { findModule } from "@/lib/nav";

export const metadata: Metadata = { title: "Collections", description: "Short reading lists for common questions about public services, and a way to publish your own." };
const LISTS: [string, string, [string, string][]][] = [
  ["New to public services", "Start here if the sector is unfamiliar.", [["/overview", "The sector in numbers"], ["/jurisdictions", "Kinds of government"], ["/follow-a-request", "One request from start to finish"], ["/academy/who-owns-a-public-service", "Course: who owns a public service"]]],
  ["For a records office", "Requests, retention and privacy.", [["/records", "Public records"], ["/service-catalog/public-records-request", "Public records request profile"], ["/simulation-lab/records-processing", "Records processing lab"], ["/regulations/state-public-records-laws", "State public records laws"], ["/academy/public-records-management", "Course: public records management"]]],
  ["For a budget class", "What each dollar figure means.", [["/follow-a-dollar", "Follow a public dollar"], ["/spending", "Federal spending"], ["/comparison", "Which figures can be compared"], ["/academy/how-appropriations-work", "Course: how appropriations work"]]],
  ["Keeping a service open", "Plans that work for everyone.", [["/continuity", "Continuity"], ["/scenario-comparison", "Compare two plans"], ["/accessibility", "Accessibility"], ["/academy/recovery-testing-basics", "Course: recovery testing"]]],
];
export default function Page() {
  return <div className="space-y-5"><PageHeader title="Collections" crumbs={crumbsFor("/collections")} description="Short reading lists for common questions. You can also save pages and publish a list of your own." />
    <ul className="grid gap-4 md:grid-cols-2">{LISTS.map(([t, d, items]) => <li key={t}><Card as="div" className="h-full"><h2 className="font-semibold">{t}</h2><p className="text-sm text-muted">{d}</p><ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">{items.map(([h, l]) => <li key={h}><Link className="link" href={h}>{l}</Link><span className="text-muted"> ({findModule(h)?.module.title ?? "Atlas"})</span></li>)}</ol></Card></li>)}</ul>
    <Callout title="Make your own">Use <strong>Save</strong> on any page, then open Reports to publish the saved pages as a list anyone can read.</Callout><Link className={buttonClass("primary")} href="/reports">Open saved pages</Link></div>;
}
