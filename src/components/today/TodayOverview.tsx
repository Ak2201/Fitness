"use client";

import Link from "next/link";
import { ArrowRight, Dumbbell, Footprints, Moon } from "lucide-react";
import { useTodayWeekday } from "@/components/training/useTodayWeekday";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { ListGroup, ListRow } from "@/components/ui/list";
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
      <Card variant="hero" className="items-center gap-5 sm:flex-row sm:gap-6">
        <div className="grid shrink-0 justify-items-center gap-2">
          <CalorieRing eaten={eaten.kcal} target={target.calories} />
          <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
            {eaten.kcal.toLocaleString("en-US")} / {target.calories.toLocaleString("en-US")} kcal eaten
          </p>
          {dayTypes && today && (
            <Badge variant={isTraining ? "brand" : "secondary"} className="h-6 gap-1.5 px-2 text-xs">
              {isTraining ? <Dumbbell aria-hidden /> : <Moon aria-hidden />}
              {isTraining ? "Training day targets" : "Rest day targets"}
            </Badge>
          )}
        </div>
        <div className="grid w-full min-w-0 grid-cols-[repeat(3,minmax(0,1fr))] gap-3 sm:flex-1">
          <MacroBar label="Protein" value={eaten.protein} target={target.proteinG} tone="protein" />
          <MacroBar label="Carbs" value={eaten.carbs} target={target.carbG} tone="carbs" />
          <MacroBar label="Fat" value={eaten.fat} target={target.fatG} tone="fat" />
        </div>
      </Card>

      {today && <TodayWorkout day={today} />}
    </>
  );
}

const WORKOUT_CARD = "flex items-center gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card";

function TodayWorkout({ day }: { day: WeekDay }) {
  const s = day.session;
  return (
    <div className="grid gap-3">
      {s?.kind === "lifting" ? (
        <Link
          href={`/workout/session/${s.id}`}
          className={`${WORKOUT_CARD} transition-[background-color,transform] duration-(--dur-fast) hover:bg-surface-2 active:scale-[0.98]`}
        >
          <IconTile tone="brand" size="lg">
            <Dumbbell />
          </IconTile>
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="text-[13px] leading-[18px] text-muted-foreground">Today&apos;s workout</p>
            <p className="text-base leading-5 font-semibold">{s.name}</p>
            <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
              {s.exerciseCount} exercises · ~{s.minutes} min
            </p>
          </div>
          {/* The card is the link; this is its "go" mark (the one orange action after the ring). */}
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground" aria-hidden>
            <ArrowRight className="size-5" />
          </span>
        </Link>
      ) : (
        <div className={WORKOUT_CARD}>
          <IconTile size="lg">
            <Moon />
          </IconTile>
          <div className="grid min-w-0 gap-0.5">
            <p className="text-[13px] leading-[18px] text-muted-foreground">Today</p>
            <p className="text-base leading-5 font-semibold">{s?.kind === "recovery" ? "Active recovery" : "Rest day"}</p>
          </div>
        </div>
      )}
      {day.cardio.length > 0 && (
        <ListGroup>
          {day.cardio.map((c, i) => (
            <ListRow key={i} icon={<Footprints />} title={CARDIO_LABELS[c.type]} value={`${c.minutes} min${c.afterLifting ? " after lifting" : ""}`} />
          ))}
        </ListGroup>
      )}
    </div>
  );
}
