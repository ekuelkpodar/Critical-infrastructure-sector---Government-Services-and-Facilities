"use client";
import { useState } from "react";
import Link from "next/link";
import { cx } from "@atlas/ui";
import { Icon } from "./Icon";

const STEPS = [
  { icon: "people", title: "A need", text: "A resident wants the county's published budget summary.", who: "Resident", href: "/service-catalog/public-records-request", link: "Service profile" },
  { icon: "law", title: "A legal duty", text: "A state records law says who may ask and what must be answered.", who: "Legislature", href: "/regulations/state-public-records-laws", link: "State records laws" },
  { icon: "screen", title: "A channel", text: "The request arrives online, by mail or at a counter. The duty is the same.", who: "Records officer", href: "/digital-services", link: "Digital services" },
  { icon: "building", title: "Places and people", text: "Three offices search. The building helps, but it is not the service.", who: "Office staff", href: "/archetypes/records-center", link: "Records center" },
  { icon: "file", title: "A record", text: "Seven documents are reviewed and prepared in an accessible format.", who: "Reviewer", href: "/records", link: "Public records" },
  { icon: "checklist", title: "An answer", text: "One response closes one request. The log shows how it happened.", who: "Records officer", href: "/follow-a-request", link: "Follow the full request" },
];

export function ServiceJourney() {
  const [i, setI] = useState(0);
  const s = STEPS[i];
  return (
    <div>
      <ol className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="Steps of a service journey">
        {STEPS.map((x, n) => (
          <li key={x.title} className="relative">
            <button type="button" aria-pressed={n === i} onClick={() => setI(n)} className={cx("flex h-full w-full items-center gap-3 rounded-lg border p-3 text-left sm:flex-col sm:items-start", n === i ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-accent")}>
              <span className={cx("grid h-10 w-10 shrink-0 place-items-center rounded-full", n === i ? "bg-accent text-accent-fg" : "bg-surface-2 text-accent")}><Icon name={x.icon} size={20} /></span>
              <span><span className="block text-xs text-muted">Step {n + 1}</span><span className="block text-sm font-semibold">{x.title}</span></span>
            </button>
          </li>
        ))}
      </ol>
      <div role="status" className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-line bg-surface p-4">
        <p className="min-w-0 flex-1 basis-72 text-[0.95rem]">{s.text}</p><p className="text-sm text-muted">Who acts: <span className="font-medium text-fg">{s.who}</span></p><Link className="link text-sm" href={s.href}>{s.link}</Link>
      </div>
    </div>
  );
}
