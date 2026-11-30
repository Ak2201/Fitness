import Link from "next/link";
import { Play } from "lucide-react";
import { startWorkout } from "@/app/(app)/workout/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** "Start workout", or "Continue" when a workout is already in progress. */
export function StartWorkoutForm({ sessionId, openWorkout }: { sessionId: string; openWorkout: { id: string; name: string } | null }) {
  if (openWorkout) {
    return (
      <Link href={`/workout/log/${openWorkout.id}`} className={cn(buttonVariants(), "h-12 w-full")}>
        <Play aria-hidden /> Continue {openWorkout.name}
      </Link>
    );
  }
  return (
    <form action={startWorkout}>
      <input type="hidden" name="sessionId" value={sessionId} />
      <Button type="submit" className="h-12 w-full">
        <Play aria-hidden /> Start workout
      </Button>
    </form>
  );
}
