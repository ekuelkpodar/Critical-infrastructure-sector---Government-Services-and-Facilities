import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { Account } from "./Account";

export const metadata: Metadata = { title: "Account", robots: { index: false, follow: false } };
export default function Page() {
  return <div><PageHeader title="Account" crumbs={[{ href: "/", label: "Home" }, { label: "Account" }]} actions={false} description="An account is optional. It lets you save private assessments and publish collections." /><Account /></div>;
}
