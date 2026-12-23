import type { Metadata } from "next";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { Reports } from "./Reports";

export const metadata: Metadata = { title: "Reports and Sharing", description: "Save pages, build a printable educational brief with sources, and share public collections of Atlas pages." };
export default function Page() {
  return (
    <div>
      <PageHeader title="Reports and Sharing" crumbs={crumbsFor("/reports")} actions={false} description="Save pages as you explore, turn them into a printable brief with their sources, or publish a collection that anyone can open with a link." />
      <Reports />
    </div>
  );
}
