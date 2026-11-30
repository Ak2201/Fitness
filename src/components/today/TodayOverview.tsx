"use client";

import Link from "next/link";
import { ChevronRight, Dumbbell, Footprints, Moon } from "lucide-react";
import { useTodayWeekday } from "@/components/training/useTodayWeekday";
import { Card, CardContent } from "@/components/ui/card";
import { CARDIO_LABELS } from "@/lib/labels";
import type { WeekDay } from "@/lib/training/week";
import { CalorieRing } from "./CalorieRing";
import { MacroBar } from "./MacroBar";

interface Targets {
  calories: number;
  proteinG: number;
  fatG: number;
  carbG: number;
}

interface Props {
  /** Plain daily target (used before the client knows today's weekday, and for plans without day types). */
  base: Targets;
  dayTypes: { training: { calories: number; carbG: number }; rest: { calories: number; carbG: number } } | null;
  week: WeekDay[] | null;
  eaten: { kcal: number; protein: number; carbs: number; fat: number };
}

/** Today's calorie/macro targets (training vs rest day) and today's workout. */
export function TodayOverview({ base, dayTypes, week, eaten }: Props) {
  const weekday = useTodayWeekday();
  const today = weekday && week ? week[weekday - 1] : null;
  const isTraining = today?.session?.kind === "lifting";

  const target: Targets =
    dayTypes && today
      ? {
          ...base,
          calories: isTraining ? dayTypes.training.calories : dayTypes.rest.calories,
          carbG: isTraining ? dayTypes.training.carbG : dayTypes.rest.carbG,
        }
      : base;

  return (
    <>
      <Card>
        <CardContent className="grid items-center gap-6 sm:grid-cols-[auto_1fr]">
          <div className="grid justify-items-center gap-2">
            <CalorieRing eaten={eaten.kcal} target={target.calories} />
            <p className="text-sm tabular-nums text-muted-foreground">
              {eaten.kcal.toLocaleString("en-US")} / {target.calories.toLocaleString("en-US")} kcal eaten
            </p>
          </div>
          <div className="grid gap-4">
            {dayTypes && today && (
              <p className="flex items-center gap-1.5 text-sm font-medium">
                {isTraining ? <Dumbbell className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
                {isTraining ? "Training day targets" : "Rest day targets"}
              </p>
            )}
            <MacroBar label="Protein" value={eaten.protein} target={target.proteinG} color="bg-sky-500" />
            <MacroBar label="Carbs" value={eaten.carbs} target={target.carbG} color="bg-emerald-500" />
            <MacroBar label="Fat" value={eaten.fat} target={target.fatG} color="bg-amber-500" />
          </div>
        </CardContent>
      </Card>

      {today && <TodayWorkout day={today} />}
    </>
  );
}

function TodayWorkout({ day }: { day: WeekDay }) {
  const s = day.session;
  return (
    <div className="grid gap-2">
      {s?.kind === "lifting" ? (
        <Link
          href={`/workout/session/${s.id}`}
          className="flex items-center gap-3 rounded-xl border bg-card px-4 py-4 transition-colors hover:bg-muted/50"
        >
          <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Dumbbell className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">Today&apos;s workout</p>
            <p className="font-semibold">{s.name}</p>
            <p className="text-sm text-muted-foreground">
              {s.exerciseCount} exercises · ~{s.minutes} min
            </p>
          </div>
          <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
        </Link>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-4">
          <span className="grid size-10 place-items-center rounded-xl bg-muted text-muted-foreground">
            <Moon className="size-5" aria-hidden />
          </span>
          <div>
            <p className="text-sm text-muted-foreground">Today</p>
            <p className="font-semibold">{s?.kind === "recovery" ? "Active recovery" : "Rest day"}</p>
          </div>
        </div>
      )}
      {day.cardio.map((c, i) => (
        <div key={i} className="flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm">
          <Footprints className="size-4 text-muted-foreground" aria-hidden />
          <span className="font-medium">{CARDIO_LABELS[c.type]}</span>
          <span className="text-muted-foreground">
            {c.minutes} min{c.afterLifting ? " after lifting" : ""}
          </span>
        </div>
      ))}
    </div>
  );
}
