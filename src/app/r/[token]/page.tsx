import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_UNITS } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { loadSharedRoutine } from "./load";
import { SaveSharedButton } from "./SaveSharedButton";
import { SharedRoutineView } from "./SharedRoutineView";

// Public (works signed out; src/lib/auth/paths.ts doesn't protect /r). Never indexed, and the token in the URL
// isn't sent on to other sites.
export const metadata: Metadata = {
  title: "Shared routine",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

export default function SharedRoutinePage({ params }: PageProps<"/r/[token]">) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-xl px-4 pt-6">
          <PageSkeleton hero={false} cards={3} />
        </main>
      }
    >
      <SharedRoutineContent params={params} />
    </Suspense>
  );
}

async function SharedRoutineContent({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const supabase = await createClient();
  const [result, claims] = await Promise.all([loadSharedRoutine(token), supabase.auth.getClaims()]);
  const userId = claims.data?.claims?.sub ?? null;
  const units = userId ? await getUnits(supabase, userId) : DEFAULT_UNITS;
  return <SharedRoutineView result={result} token={token} signedIn={Boolean(userId)} units={units} saveButton={<SaveSharedButton token={token} />} />;
}
