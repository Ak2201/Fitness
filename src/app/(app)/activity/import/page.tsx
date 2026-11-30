import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { HealthImport } from "@/components/activity/HealthImport";

export const metadata: Metadata = { title: "Import Apple Health" };

export default function ImportPage() {
  return (
    <div className="grid gap-5">
      <Link href="/activity" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Activity
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Import Apple Health</h1>
      <HealthImport />
    </div>
  );
}
