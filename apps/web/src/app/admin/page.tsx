import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { Admin } from "./Admin";

export const metadata: Metadata = { title: "Administration", robots: { index: false, follow: false } };
export default function Page() {
  return <div><PageHeader title="Administration" crumbs={[{ href: "/", label: "Home" }, { href: "/browse/data", label: "Data and Administration" }, { label: "Administration" }]} actions={false} description="Review queue, user roles and audit log. Reviewers can reject; only administrators can publish." /><Admin /></div>;
}
