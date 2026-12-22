import { Footprints } from "lucide-react";
import { CARDIO_LABELS } from "@/lib/labels";
import type { CardioPlan } from "@/lib/training/cardio";
import { DAY_SHORT } from "@/lib/training/schedule";

const INTENSITY_LABEL = { light: "Easy", moderate: "Moderate", vigorous: "Hard" } as const;

export function CardioPlanCard({ plan }: { plan: CardioPlan }) {
  return (
    <div className="grid gap-3">
      <ul className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
        {plan.sessions.map((s, i) => (
          <li key={i} className="flex min-h-14 items-center gap-3 px-4 py-3 text-sm">
            <span className="w-10 shrink-0 font-semibold">{DAY_SHORT[s.dayOfWeek - 1]}</span>
            <span className="min-w-0 flex-1 text-[15px] leading-5 font-medium">
              {CARDIO_LABELS[s.type]}
              {s.afterLifting && <span className="font-normal text-muted-foreground"> · after lifting</span>}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {s.minutes} min · {INTENSITY_LABEL[s.intensity]}
            </span>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-2 text-sm">
        <Footprints className="size-4 shrink-0 text-info-text" aria-hidden />
        <span className="min-w-0">
        Aim for <span className="font-medium tabular-nums">{plan.dailySteps.toLocaleString("en-US")} steps</span> a
        day · {plan.weeklyMinutes} min of cardio a week
        </span>
      </p>
      <p className="text-[13px] leading-[18px] text-muted-foreground">
        Calories burned in cardio aren&apos;t added to your food targets, so they aren&apos;t counted twice.
      </p>
    </div>
  );
}
