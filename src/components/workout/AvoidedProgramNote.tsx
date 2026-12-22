import Link from "next/link";
import { Ban } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { avoidedInProgram } from "@/lib/training/avoid";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { getWorkoutSettings } from "@/lib/workouts/settingsQueries";

/**
 * A quiet note on a ready-made program that uses exercises on the user's avoid list (Phase 16). Server component;
 * renders nothing when the program has none. Saving the program is still allowed: swap them in the routine editor.
 */
export async function AvoidedProgramNote({ program }: { program: { routines: readonly { exercises: readonly { slug: string }[] }[] } }) {
  const { supabase, userId } = await requireUser();
  const settings = await getWorkoutSettings(supabase, userId);
  const slugs = avoidedInProgram(program, settings.avoidExercises);
  if (slugs.length === 0) return null;
  const names = slugs.map((s) => EXERCISES_BY_SLUG.get(s)?.name ?? s);
  return (
    <p className="flex items-start gap-2 rounded-xl bg-warning-soft px-3.5 py-3 text-sm" data-testid="avoided-program-note">
      <Ban className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
      <span className="grid min-w-0 justify-items-start">
        <span>
          This program includes {slugs.length === 1 ? "an exercise" : `${slugs.length} exercises`} you avoid: {names.join(", ")}. After saving, swap{" "}
          {slugs.length === 1 ? "it" : "them"} in the routine editor.
        </span>
        <Link href="/more/workout-settings/avoid" className="-mb-2 inline-flex min-h-11 items-center font-medium text-brand-text underline-offset-4 hover:underline">
          Edit your list
        </Link>
      </span>
    </p>
  );
}
