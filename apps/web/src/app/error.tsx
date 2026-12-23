"use client";
import { ErrorState } from "@atlas/ui";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return <div className="mx-auto max-w-xl py-10"><ErrorState message={error.message || "This page could not be loaded."} onRetry={reset} /></div>;
}
