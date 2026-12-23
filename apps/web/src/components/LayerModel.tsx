"use client";
import { useId, useState } from "react";
import { Badge, Card, cx } from "@atlas/ui";
import { Icon } from "./Icon";

export const LAYERS = [
  { key: "governance", label: "Governance", icon: "law" }, { key: "people", label: "People", icon: "people" }, { key: "process", label: "Process", icon: "process" },
  { key: "information", label: "Information", icon: "file" }, { key: "technology", label: "Technology", icon: "screen" }, { key: "building", label: "Building services", icon: "building" },
] as const;
/** What a move to another office generally does to each layer. Teaching text, not a plan for any real office. */
export const MOVE: Record<string, { change: "Unchanged" | "Adjusted" | "Changed"; text: string }> = {
  governance: { change: "Unchanged", text: "The same body stays legally responsible. The same laws, deadlines and appeal rights apply." },
  people: { change: "Adjusted", text: "The same roles do the work. Staff and visitors need early notice, and some travel further." },
  process: { change: "Adjusted", text: "The steps stay the same. In-person appointments and paper handoffs are rescheduled." },
  information: { change: "Adjusted", text: "Published hours, directions and forms are updated. Records keep the same owner and retention rules." },
  technology: { change: "Adjusted", text: "Counter equipment and network links are set up again. The online and telephone channels keep their addresses." },
  building: { change: "Changed", text: "The space, entrance, heating and accessibility features are different and must be checked before opening." },
};

/** A conceptual six-layer model of a service or place, with a text outline that stays in step with the picture. */
export function LayerModel({ name, layers, channels = [] }: { name: string; layers: Record<string, string[]>; channels?: string[] }) {
  const [on, setOn] = useState<string>("people");
  const [moved, setMoved] = useState(false);
  const id = useId();
  const shown = LAYERS.filter((l) => layers[l.key]?.length);
  const step = (d: number) => { const i = shown.findIndex((l) => l.key === on); const n = shown[(i + d + shown.length) % shown.length]; setOn(n.key); document.getElementById(`${id}-${n.key}`)?.focus(); };
  const cur = shown.find((l) => l.key === on) ?? shown[0];
  return (
    <Card aria-labelledby={`${id}-h`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div><h2 id={`${id}-h`} className="text-base font-semibold">Layered model</h2><p className="text-sm text-muted">Choose a layer. This is a general picture, not a floor plan or a real office.</p></div>
        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm font-medium"><input type="checkbox" checked={moved} onChange={(e) => setMoved(e.target.checked)} />Move the office</label>
      </div>
      <div className="grid gap-5 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <svg viewBox="0 0 300 296" className="mx-auto w-full max-w-[300px]" role="img" aria-label={`Six stacked layers of ${name}. ${cur.label} is selected.`}>
          {[...shown].reverse().map((l, r) => {
            const i = shown.length - 1 - r; const y = 10 + i * 42; const sel = l.key === cur.key; const m = MOVE[l.key].change;
            const dx = moved && l.key === "building" ? 26 : 0;
            return (
              <g key={l.key} transform={`translate(${dx} ${y})`} onClick={() => setOn(l.key)} style={{ cursor: "pointer", transition: "transform .3s" }}>
                <path d="M130 0L250 34 130 68 10 34z" fill={sel ? "var(--accent)" : "var(--surface-2)"} stroke={moved && m !== "Unchanged" ? "var(--caution)" : sel ? "var(--accent)" : "var(--muted)"} strokeWidth={moved && m === "Changed" ? 3 : 1.5} strokeDasharray={moved && m === "Adjusted" ? "5 4" : undefined} />
                <text x="130" y="51" textAnchor="middle" fontSize="12" fontWeight="600" fill={sel ? "var(--accent-fg)" : "var(--fg)"}>{l.label}</text>
              </g>
            );
          })}
        </svg>
        <div>
          <div role="tablist" aria-label="Layers" className="flex flex-wrap gap-1.5" onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); step(1); } if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); step(-1); } }}>
            {shown.map((l) => <button key={l.key} id={`${id}-${l.key}`} type="button" role="tab" aria-selected={l.key === cur.key} aria-controls={`${id}-panel`} tabIndex={l.key === cur.key ? 0 : -1} onClick={() => setOn(l.key)}
              className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", l.key === cur.key ? "border-transparent bg-accent text-accent-fg" : "border-line text-muted hover:text-fg")}><Icon name={l.icon} size={14} />{l.label}</button>)}
          </div>
          <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${cur.key}`} className="mt-3 rounded-lg bg-surface-2 p-3">
            <ul className="list-disc space-y-1 pl-5 text-sm">{layers[cur.key].map((x) => <li key={x}>{x}</li>)}</ul>
            {moved && <p className="mt-3 border-t border-line pt-2 text-sm"><Badge tone={MOVE[cur.key].change === "Unchanged" ? "positive" : "caution"}>{MOVE[cur.key].change}</Badge> {MOVE[cur.key].text}</p>}
          </div>
          <details className="mt-3 text-sm" open={moved}><summary className="cursor-pointer font-medium text-accent">Text outline of all layers</summary>
            <ol className="mt-2 space-y-1.5" aria-label={`Outline of ${name}`}>
              {shown.map((l) => <li key={l.key} aria-current={l.key === cur.key ? "true" : undefined} className={cx("rounded border-l-2 pl-2", l.key === cur.key ? "border-accent" : "border-line")}><span className="font-medium">{l.label}: </span>{layers[l.key].join("; ")}.{moved && <span className="text-muted"> {MOVE[l.key].change}: {MOVE[l.key].text}</span>}</li>)}
            </ol>
          </details>
          {moved && <p role="status" className="mt-3 text-sm"><span className="font-medium">What the move shows. </span>The delivery channel changes{channels.length ? ` (${channels.length} channels are listed for this record)` : ""}, but legal responsibility does not. A building is not the service.</p>}
        </div>
      </div>
    </Card>
  );
}
