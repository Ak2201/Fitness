import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { CoachChat } from "@/components/ai/CoachChat";
import { Skeleton } from "@/components/ui/skeleton";
import { aiConfigured } from "@/lib/ai/config";

export const metadata: Metadata = { title: "Coach" };

export default function CoachPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Coach" />
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-2xl" />}>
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
