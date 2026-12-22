import Link from "next/link";
import type { ReactNode } from "react";
import { CircleAlert, Dumbbell, Link2Off, LogIn } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { RoutinePreview } from "@/components/workout/routines/RoutinePreview";
import { APP_NAME, DISCLAIMER } from "@/lib/config";
import type { Units } from "@/lib/units";
import { sharedTrackingType } from "@/lib/workouts/routineShare";
import { routineCounts } from "@/lib/workouts/routines";
import type { SharedRoutineState } from "./load";

/**
 * The public page of a shared routine (/r/[token]), read-only. Signed in, `saveButton` copies it; signed out,
 * a log-in link brings you back here. Unknown, revoked and malformed links all show the same message.
 */
export function SharedRoutineView({
  result,
  token,
  signedIn,
  units,
  saveButton,
}: {
  result: SharedRoutineState;
  token: string;
  signedIn: boolean;
  units: Units;
  saveButton?: ReactNode;
}) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-xl grid-cols-[minmax(0,1fr)] content-start gap-6 px-4 pt-6 pb-10">
      <Link href="/" className="flex min-h-11 w-fit items-center gap-3 rounded-xl text-base font-semibold">
        <IconTile solid>
          <Dumbbell />
        </IconTile>
        {APP_NAME}
      </Link>
      {result.state === "ok" ? (
        <Routine routine={result.routine} token={token} signedIn={signedIn} units={units} saveButton={saveButton} />
      ) : result.state === "missing" ? (
        <>
          <h1 className="type-title">Shared routine</h1>
          <EmptyState
            icon={Link2Off}
            action={
              <Link href="/" className={buttonVariants({ variant: "tonal" })}>
                Go to {APP_NAME}
              </Link>
            }
          >
            This link no longer works. The owner may have stopped sharing it: ask them for a new link.
          </EmptyState>
        </>
      ) : (
        <>
          <h1 className="type-title">Shared routine</h1>
          <EmptyState icon={CircleAlert}>Couldn&apos;t load this routine. Please try again in a moment.</EmptyState>
        </>
      )}
    </main>
  );
}

function Routine({
  routine,
  token,
  signedIn,
  units,
  saveButton,
}: {
  routine: Extract<SharedRoutineState, { state: "ok" }>["routine"];
  token: string;
  signedIn: boolean;
  units: Units;
  saveButton?: ReactNode;
}) {
  const counts = routineCounts(routine.exercises);
  const next = encodeURIComponent(`/r/${token}`);
  return (
    <>
      <div className="grid gap-2">
        <PageHeader
          overline="Shared routine"
          wrap
          title={routine.name}
          description={`${counts.exercises} ${counts.exercises === 1 ? "exercise" : "exercises"} · ${counts.sets} ${counts.sets === 1 ? "set" : "sets"}`}
        />
        {routine.notes && <p className="text-sm break-words">{routine.notes}</p>}
      </div>

      {signedIn ? (
        saveButton
      ) : (
        <div className="grid gap-2">
          <Link href={`/login?next=${next}`} className={buttonVariants({ size: "xl", className: "w-full" })}>
            <LogIn aria-hidden /> Log in to save it
          </Link>
          <p className="text-center text-sm text-muted-foreground">
            New here?{" "}
            <Link href="/signup" className="font-medium text-brand-text underline underline-offset-4">
              Create a free account
            </Link>
          </p>
        </div>
      )}

      <RoutinePreview
        headingLevel={2}
        units={units}
        exercises={routine.exercises.map((e, i) => ({
          key: `${i}-${e.exerciseSlug}`,
          name: e.exerciseName,
          trackingType: sharedTrackingType(e),
          supersetGroup: e.supersetGroup,
          restSeconds: e.restSeconds,
          notes: e.notes,
          sets: e.sets,
        }))}
      />
      <p className="text-[13px] leading-[18px] text-muted-foreground">
        &ldquo;Auto&rdquo; sets get their target when you start: last time&apos;s numbers plus a little more. Weights and notes aren&apos;t shared. Saving makes your own copy;
        changes to it never affect the original. {DISCLAIMER}
      </p>
    </>
  );
}
