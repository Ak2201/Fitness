import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { getUnits } from "@/lib/units/queries";
import { UnitsForm } from "./UnitsForm";

export const metadata: Metadata = { title: "Units" };

export default function UnitsPage() {
  return (
    <div className="grid gap-5">
      <Link href="/more" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> More
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Units</h1>
        <p className="mt-1 text-sm text-muted-foreground">How workouts show and take weights and distances. Your logged numbers stay exactly the same.</p>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={1} />}>
        <UnitsContent />
      </Suspense>
    </div>
  );
}

async function UnitsContent() {
  const { supabase, userId } = await requireUser();
  return <UnitsForm initial={await getUnits(supabase, userId)} />;
}
