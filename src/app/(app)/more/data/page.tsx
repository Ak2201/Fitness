import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { DataControls } from "./DataControls";

export const metadata: Metadata = { title: "Your data" };

export default function DataPage() {
  return (
    <div className="grid gap-5">
      <Link href="/more" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> More
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your data</h1>
        <p className="mt-1 text-sm text-muted-foreground">Everything you log is yours: take a copy any time, or delete it all.</p>
      </div>
      <DataControls />
    </div>
  );
}
