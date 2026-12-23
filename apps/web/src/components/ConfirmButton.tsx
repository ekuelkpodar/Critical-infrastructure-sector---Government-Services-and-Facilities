"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@atlas/ui";

/** Two-step inline confirmation for destructive actions (no blocking browser dialog). */
export function ConfirmButton({ children, confirmLabel = "Confirm", onConfirm, size = "sm", variant = "ghost", disabled }: { children: ReactNode; confirmLabel?: string; onConfirm: () => void; size?: "sm" | "md"; variant?: "ghost" | "secondary" | "danger"; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 6000); return () => clearTimeout(t); }, [armed]);
  if (!armed) return <Button size={size} variant={variant} disabled={disabled} onClick={() => setArmed(true)}>{children}</Button>;
  return <span className="inline-flex items-center gap-1.5" role="group" aria-label="Confirm action"><Button size={size} variant="danger" autoFocus onClick={() => { setArmed(false); onConfirm(); }}>{confirmLabel}</Button><Button size={size} onClick={() => setArmed(false)}>Cancel</Button></span>;
}
