import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { parseLengthUnit } from "@/lib/progress/measurements";
import { getUnits } from "@/lib/units/queries";
import { pageGrid } from "../styles";
import { UnitsForm } from "./UnitsForm";

export const metadata: Metadata = { title: "Units" };

export default function UnitsPage() {
  return (
    <div className={pageGrid}>
      <PageHeader
        title="Units"
        description="How workouts show and take weights and distances. Your logged numbers stay exactly the same."
        back={{ href: "/more", label: "More" }}
      />
      <Suspense fallback={<PageSkeleton hero={false} cards={1} />}>
        <UnitsContent />
      </Suspense>
    </div>
  );
}

async function UnitsContent() {
  const { supabase, userId } = await requireUser();
  const [units, { data: lengths }] = await Promise.all([getUnits(supabase, userId), supabase.from("profiles").select("length_unit").eq("id", userId).maybeSingle()]);
  return <UnitsForm initial={units} initialLength={parseLengthUnit(lengths?.length_unit)} />;
}
