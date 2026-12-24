import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { unavailableInPlan, type EquipmentItem } from "@/lib/training/equipment";
import { RebuildPlanButton } from "./RebuildPlanButton";

/**
 * A quiet note when your plan has exercises that need equipment you don't have (Phase 19). Renders nothing otherwise
 * (always nothing with the default "everything" equipment). Rebuilding swaps them wherever another option exists;
 * a slot with no option keeps its exercise, so the note can stay after a rebuild.
 */
export function EquipmentPlanNote({ slugs, items }: { slugs: readonly string[]; items: readonly EquipmentItem[] }) {
  const missing = unavailableInPlan(slugs, items, (s) => EXERCISES_BY_SLUG.get(s));
  if (missing.length === 0) return null;
  const names = missing.map((s) => EXERCISES_BY_SLUG.get(s)?.name ?? s);
  return (
    <div className="grid gap-3 rounded-xl bg-warning-soft px-3.5 py-3 text-sm" data-testid="equipment-plan-note">
      <p className="flex items-start gap-2">
        <Dumbbell className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
        <span className="min-w-0">
          {missing.length === 1 ? "This exercise in your plan needs" : `${missing.length} exercises in your plan need`} equipment you don&apos;t have: {names.join(", ")}.
          Rebuilding your plan swaps {missing.length === 1 ? "it" : "them"} wherever there&apos;s another option.
        </span>
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 min-[420px]:grid-cols-2">
        <RebuildPlanButton variant="tonal" />
        <Link href="/more/workout-settings" className="inline-flex min-h-11 items-center justify-center font-medium text-brand-text underline-offset-4 hover:underline">
          Where you train
        </Link>
      </div>
    </div>
  );
}
