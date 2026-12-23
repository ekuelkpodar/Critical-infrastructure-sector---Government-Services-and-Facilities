import type { Metadata } from "next";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { Assistant } from "./Assistant";

export const metadata: Metadata = { title: "Cited assistant", description: "Ask about public services and get passages from the Atlas with their sources." };
export default function Page() {
  return (
    <div>
      <PageHeader title="Cited assistant" crumbs={crumbsFor("/assistant")} actions={false}
        description="Ask a question in plain language. Answers come only from public Atlas records and show the passages and sources used. If the evidence is not there, the assistant says so." />
      <Assistant />
    </div>
  );
}
