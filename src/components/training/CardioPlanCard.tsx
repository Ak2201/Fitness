import { Footprints } from "lucide-react";
import { CARDIO_LABELS } from "@/lib/labels";
import type { CardioPlan } from "@/lib/training/cardio";
import { DAY_SHORT } from "@/lib/training/schedule";

const INTENSITY_LABEL = { light: "Easy", moderate: "Moderate", vigorous: "Hard" } as const;

export function CardioPlanCard({ plan }: { plan: CardioPlan }) {
  return (
    <div className="grid gap-3">
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {plan.sessions.map((s, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-3 text-sm">
            <span className="w-10 font-semibold">{DAY_SHORT[s.dayOfWeek - 1]}</span>
            <span className="flex-1 font-medium">
              {CARDIO_LABELS[s.type]}
              {s.afterLifting && <span className="font-normal text-muted-foreground"> · after lifting</span>}
            </span>
            <span className="tabular-nums text-muted-foreground">
              {s.minutes} min · {INTENSITY_LABEL[s.intensity]}
            </span>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-2 text-sm">
        <Footprints className="size-4 text-muted-foreground" aria-hidden />
        Aim for <span className="font-medium tabular-nums">{plan.dailySteps.toLocaleString("en-US")} steps</span> a
        day · {plan.weeklyMinutes} min of cardio a week
      </p>
      <p className="text-sm text-muted-foreground">
        Calories burned in cardio aren&apos;t added to your food targets, so they aren&apos;t counted twice.
      </p>
    </div>
  );
}
