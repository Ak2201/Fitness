import { Suspense } from "react";
import { requireUser } from "@/lib/auth/session";
import { getRunningFast } from "@/lib/fasting/queries";
import { FastingCardView } from "./FastingCardView";

/** Food tools row (an `<li>`): the running fast with a live timer, or a link to start one. Streams in on its own. */
export function FastingCard() {
  return (
    <Suspense fallback={null}>
      <FastingCardData />
    </Suspense>
  );
}

async function FastingCardData() {
  const { supabase } = await requireUser();
  const running = await getRunningFast(supabase);
  return <FastingCardView running={running} />;
}
