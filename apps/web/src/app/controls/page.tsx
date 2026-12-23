import type { Metadata } from "next";
import { Callout } from "@atlas/ui";
import { Library } from "@/components/Library";

export const metadata: Metadata = { title: "Controls library", description: "Defensive controls for public services across Govern, Identify, Protect, Detect, Respond and Recover." };
const F = ["Govern", "Identify", "Protect", "Detect", "Respond", "Recover"].map((v) => ({ value: v, label: v }));
export default function Page() {
  return <Library href="/controls" table="security_controls" noun="controls" title="Controls library" facets={[{ key: "category", label: "Function", values: F }]} metaKeys={[{ key: "owner_role", tone: "neutral" }]}
    description="Each control names an owner, a checklist, the evidence to keep, a review schedule and a way to tell whether it works."
    notice={<Callout title="Defensive and general">The six functions come from the NIST Cybersecurity Framework 2.0, which is voluntary for most organizations. Nothing here describes a real system or a weakness.</Callout>} />;
}
