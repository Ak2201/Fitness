import Link from "next/link";
import { ChevronRight, Play } from "lucide-react";

export function OpenWorkoutBanner({ workout }: { workout: { id: string; name: string } }) {
  return (
    <Link
      href={`/workout/log/${workout.id}`}
      className="flex items-center gap-3 rounded-xl bg-primary px-4 py-3 text-primary-foreground transition-opacity hover:opacity-90"
    >
      <Play className="size-5 shrink-0" aria-hidden />
      <span className="flex-1 font-medium">{workout.name} in progress. Continue</span>
      <ChevronRight className="size-4" aria-hidden />
    </Link>
  );
}
