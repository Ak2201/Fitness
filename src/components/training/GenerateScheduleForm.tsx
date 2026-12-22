import { CalendarDays } from "lucide-react";
import { generateProgram } from "@/app/(app)/plan/[planId]/actions";
import { Button } from "@/components/ui/button";

/** Shown when a plan has no program yet (created before Phase 2, or generation failed). */
export function GenerateScheduleForm({ planId }: { planId: string }) {
  return (
    <form action={generateProgram} className="grid gap-3 rounded-2xl border border-dashed border-border-strong/50 p-5">
      <input type="hidden" name="planId" value={planId} />
      <p className="flex items-center gap-2 text-[15px] leading-5 font-semibold">
        <CalendarDays className="size-4 text-muted-foreground" aria-hidden /> No weekly schedule yet
      </p>
      <p className="text-sm text-muted-foreground">
        Build your workout split, exercises sized to your session length, training vs rest-day targets and a cardio plan.
      </p>
      <Button type="submit" size="lg" className="w-full sm:w-auto">
        Generate my schedule
      </Button>
    </form>
  );
}
