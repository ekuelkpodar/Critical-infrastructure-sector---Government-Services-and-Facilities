import Link from "next/link";
import { EmptyState, buttonClass } from "@atlas/ui";

export default function NotFound() {
  return <div className="mx-auto max-w-xl py-10"><h1 className="sr-only">Page not found</h1><EmptyState title="Page not found" action={<Link href="/" className={buttonClass("primary")}>Go to the Atlas home</Link>}>The page may have moved, or the record is not published.</EmptyState></div>;
}
