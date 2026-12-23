import type { ReactNode } from "react";
import { AlertTriangle, FlaskConical, Info, Inbox, RefreshCw, ShieldAlert } from "lucide-react";
import type { Classification, SourceRef } from "@atlas/types";
import { cx } from "./format";

export function Card({ children, className, as: As = "section", ...rest }: { children: ReactNode; className?: string; as?: any; [k: string]: any }) {
  return <As className={cx("rounded-lg border border-line bg-surface p-4 sm:p-5", className)} {...rest}>{children}</As>;
}

export function CardTitle({ children, sub, action, id }: { children: ReactNode; sub?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div><h2 id={id} className="text-base font-semibold text-fg">{children}</h2>{sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}</div>
      {action && <div className="no-print flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

type Tone = "neutral" | "accent" | "positive" | "caution" | "danger" | "synthetic";
const TONES: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted border-line", accent: "bg-accent-soft text-accent border-transparent",
  positive: "bg-positive-soft text-positive border-transparent", caution: "bg-caution-soft text-caution border-transparent",
  danger: "bg-danger-soft text-danger border-transparent", synthetic: "bg-synthetic-soft text-synthetic border-transparent",
};
export function Badge({ children, tone = "neutral", className, title }: { children: ReactNode; tone?: Tone; className?: string; title?: string }) {
  return <span title={title} className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium", TONES[tone], className)}>{children}</span>;
}

export function SyntheticBadge({ label = "Synthetic data" }: { label?: string }) {
  return <Badge tone="synthetic" title="Fictional, illustrative data. Not a statement about any real facility or organisation."><FlaskConical size={12} aria-hidden />{label}</Badge>;
}

export function ClassificationBadge({ value }: { value: Classification | string }) {
  if (value === "synthetic") return <SyntheticBadge />;
  if (value === "public_statistical") return <Badge tone="accent">Public statistics</Badge>;
  if (value === "public_educational") return <Badge>Educational content</Badge>;
  return <Badge tone="caution">{String(value).replace(/_/g, " ")}</Badge>;
}

const BTN = "inline-flex items-center justify-center gap-1.5 rounded-md border text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const BTN_VARIANTS = {
  primary: "border-transparent bg-accent text-accent-fg hover:opacity-90",
  secondary: "border-line bg-surface text-fg hover:bg-surface-2",
  ghost: "border-transparent text-muted hover:bg-surface-2 hover:text-fg",
  danger: "border-transparent bg-danger text-white hover:opacity-90",
};
export function buttonClass(variant: keyof typeof BTN_VARIANTS = "secondary", size: "sm" | "md" = "md") {
  return cx(BTN, BTN_VARIANTS[variant], size === "sm" ? "px-2 py-1" : "px-3 py-1.5");
}
export function Button({ variant = "secondary", size = "md", className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BTN_VARIANTS; size?: "sm" | "md" }) {
  return <button type="button" className={cx(buttonClass(variant, size), className)} {...rest} />;
}

export function Callout({ tone = "info", title, children }: { tone?: "info" | "caution" | "danger" | "synthetic"; title?: string; children: ReactNode }) {
  const styles = { info: "border-line bg-surface-2", caution: "border-transparent bg-caution-soft", danger: "border-transparent bg-danger-soft", synthetic: "border-transparent bg-synthetic-soft" }[tone];
  const Icon = tone === "info" ? Info : tone === "synthetic" ? FlaskConical : tone === "danger" ? ShieldAlert : AlertTriangle;
  const color = { info: "text-accent", caution: "text-caution", danger: "text-danger", synthetic: "text-synthetic" }[tone];
  return (
    <div role="note" className={cx("flex gap-3 rounded-lg border p-3 text-sm", styles)}>
      <Icon size={18} className={cx("mt-0.5 shrink-0", color)} aria-hidden />
      <div className="min-w-0">{title && <p className="font-semibold text-fg">{title}</p>}<div className="text-fg/90">{children}</div></div>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-line bg-surface px-6 py-10 text-center">
      <Inbox className="text-muted" size={28} aria-hidden />
      <p className="mt-3 font-semibold">{title}</p>
      {children && <div className="mt-1 max-w-prose text-sm text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-lg border border-transparent bg-danger-soft px-6 py-8 text-center">
      <AlertTriangle className="text-danger" size={26} aria-hidden />
      <p className="mt-2 font-semibold">Something went wrong</p>
      <p className="mt-1 max-w-prose text-sm">{message}</p>
      {onRetry && <Button className="mt-4" onClick={onRetry}><RefreshCw size={14} aria-hidden />Try again</Button>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("animate-pulse rounded-md bg-surface-2", className ?? "h-24")} />;
}
export function Loading({ label = "Loading", rows = 3 }: { label?: string; rows?: number }) {
  return <div role="status" aria-live="polite" className="space-y-3"><span className="sr-only">{label}…</span>{Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-20" />)}</div>;
}

export function SourceList({ sources, title = "Sources" }: { sources: SourceRef[]; title?: string }) {
  if (!sources?.length) return null;
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-1.5 space-y-1 text-sm">
        {sources.map((s) => (
          <li key={s.slug} className="text-muted">
            {s.url ? <a className="link" href={s.url} target="_blank" rel="noreferrer noopener">{s.name}</a> : <span className="text-fg">{s.name}</span>}
            {s.publisher && <span> — {s.publisher}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DefinitionList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-1.5 text-sm">
      {items.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => (
        <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>
      ))}
    </dl>
  );
}

export function Field({ label, children, hint, htmlFor }: { label: string; children: ReactNode; hint?: string; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm">
      <span className="mb-1 block font-medium text-fg">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
export const inputClass = "w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm text-fg placeholder:text-muted";

export function Select({ value, onChange, options, label, className }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string; className?: string }) {
  return (
    <label className={cx("flex flex-col gap-1 text-xs font-medium text-muted", className)}>
      {label}
      <select className={cx(inputClass, "pr-7 font-normal")} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
