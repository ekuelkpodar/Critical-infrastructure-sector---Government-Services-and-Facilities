import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { ADMIN_VIEWS } from "@/lib/nav";
import { Admin } from "../Admin";

type P = { params: Promise<{ view: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { view } = await params; return { title: ADMIN_VIEWS.find((x) => x.key === view)?.title ?? "Not found", robots: { index: false, follow: false } }; }
export default async function Page({ params }: P) {
  const { view } = await params;
  const v = ADMIN_VIEWS.find((x) => x.key === view);
  if (!v) notFound();
  return <div><PageHeader title={v.title} crumbs={[{ href: "/", label: "Home" }, { href: "/admin/review", label: "Administration" }, { label: v.title }]} actions={false} description={`${v.purpose}. Reviewers can read and reject. Only administrators can publish.`} /><Admin view={v.key} /></div>;
}
