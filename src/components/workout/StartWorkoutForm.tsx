import Link from "next/link";
import { Play } from "lucide-react";
import { startWorkout } from "@/app/(app)/workout/actions";
import { Button, buttonVariants } from "@/components/ui/button";

/** "Start workout", or "Continue" when a workout is already in progress. */
export function StartWorkoutForm({
  sessionId,
  openWorkout,
  label = "Start workout",
  variant = "default",
}: {
  sessionId: string;
  openWorkout: { id: string; name: string } | null;
  label?: string;
  variant?: "default" | "outline";
}) {
  if (openWorkout) {
    return (
      <Link
        href={`/workout/log/${openWorkout.id}`}
        className={buttonVariants({ size: "xl", className: "w-full min-w-0" })}
      >
        <Play aria-hidden /> <span className="truncate">Continue {openWorkout.name}</span>
      </Link>
    );
  }
  return (
    <form action={startWorkout}>
      <input type="hidden" name="sessionId" value={sessionId} />
      <Button
        type="submit"
        variant={variant}
        size={variant === "default" ? "xl" : "lg"}
        className="w-full"
      >
        <Play aria-hidden /> {label}
      </Button>
    </form>
  );
}
