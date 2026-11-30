import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CoachChat } from "@/components/ai/CoachChat";
import { Skeleton } from "@/components/ui/skeleton";
import { aiConfigured } from "@/lib/ai/config";

export const metadata: Metadata = { title: "Coach" };

export default function CoachPage() {
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Coach</h1>
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
        <Coach />
      </Suspense>
    </div>
  );
}

/** Checked per request, so adding the API key takes effect without a rebuild. */
async function Coach() {
  await connection();
  return <CoachChat enabled={aiConfigured()} />;
}
