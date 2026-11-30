import type { Metadata } from "next";
import { CalendarDays, Dumbbell } from "lucide-react";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Workout" };

export default function WorkoutPage() {
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Workout</h1>
      <ComingSoon
        icon={CalendarDays}
        title="Weekly schedule"
        phase={2}
        description="A split chosen from your training days (3: Full Body A/B/A · 4: Upper/Lower · 5: Push/Pull/Legs/Upper/Lower)."
        bullets={["60+ exercise library", "Exercises sized to your session length", "Progression and deload rules"]}
      />
      <ComingSoon
        icon={Dumbbell}
        title="Live session logging"
        phase={4}
        description="Log weight, reps and RPE per set, with last session's numbers next to today's targets."
      />
    </div>
  );
}
