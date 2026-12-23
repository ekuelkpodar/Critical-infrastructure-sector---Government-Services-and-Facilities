"use client";
import { useEffect, useState } from "react";
import { Compass, X } from "lucide-react";
import { Button } from "@atlas/ui";

const STEPS = [
  { target: "tour-sector", title: "Start with the definition", body: "A plain-language description of the sector and the agency responsible for it." },
  { target: "tour-kpis", title: "Every number shows its work", body: "Cards show the value, period, geography and publisher. Open “Definition and source” for methodology and limitations." },
  { target: "tour-charts", title: "Charts are interactive and exportable", body: "Hover for values, switch to a table view, or download CSV, SVG or PNG. Tiles and bars link to deeper pages." },
  { target: "main", title: "Go anywhere", body: "Use the navigation groups on the left, or press Ctrl K (or /) to search chemicals, industries, controls, regulations and courses." },
];

/** A short, skippable, keyboard-operable guided tour for first-time visitors. */
export function Tour() {
  const [step, setStep] = useState<number | null>(null);
  const [offer, setOffer] = useState(false);
  useEffect(() => { try { setOffer(localStorage.getItem("atlas.tour") !== "done"); } catch {} }, []);
  useEffect(() => {
    if (step === null) return;
    const el = document.getElementById(STEPS[step].target);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    el?.classList.add("ring-2", "ring-accent", "ring-offset-2");
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") finish(); };
    window.addEventListener("keydown", onKey);
    return () => { el?.classList.remove("ring-2", "ring-accent", "ring-offset-2"); window.removeEventListener("keydown", onKey); };
  }, [step]);
  const finish = () => { setStep(null); setOffer(false); try { localStorage.setItem("atlas.tour", "done"); } catch {} };
  if (step === null) {
    return (
      <div className="no-print flex flex-wrap items-center gap-3 rounded-lg border border-line bg-accent-soft px-4 py-2.5 text-sm">
        <Compass size={16} aria-hidden className="text-accent" />
        <span>{offer ? "First visit? Take a one-minute tour of this dashboard." : "Want a refresher on how this dashboard works?"}</span>
        <Button size="sm" variant="primary" onClick={() => setStep(0)}>Start the tour</Button>
        {offer && <Button size="sm" variant="ghost" onClick={finish}>Dismiss</Button>}
      </div>
    );
  }
  const s = STEPS[step];
  return (
    <div role="dialog" aria-label="Guided tour" aria-live="polite" className="no-print fixed bottom-4 right-4 z-40 w-[min(360px,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-4 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-muted">Step {step + 1} of {STEPS.length}</p>
        <button type="button" aria-label="Close tour" onClick={finish} className="rounded text-muted hover:text-fg"><X size={16} aria-hidden /></button>
      </div>
      <h2 className="mt-1 font-semibold">{s.title}</h2>
      <p className="mt-1 text-sm text-muted">{s.body}</p>
      <div className="mt-3 flex justify-between">
        <Button size="sm" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</Button>
        {step < STEPS.length - 1 ? <Button size="sm" variant="primary" autoFocus onClick={() => setStep(step + 1)}>Next</Button> : <Button size="sm" variant="primary" autoFocus onClick={finish}>Finish</Button>}
      </div>
    </div>
  );
}
