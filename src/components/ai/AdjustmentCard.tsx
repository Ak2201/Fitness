"use client";

import { bodyWeightDelta, type WeightUnit } from "@/lib/units";
import { Scale, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { applyAdjustment, dismissAdjustment, getWeeklyCheck, type WeeklyCheck } from "@/app/(app)/progress/adjustActions";
import { Button } from "@/components/ui/button";
import { DISCLAIMER } from "@/lib/config";

const fmt = (n: number, unit: WeightUnit) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${bodyWeightDelta(Math.abs(n), unit)}`;

/**
 * This week's calorie check. `actionableOnly` (for Today) hides it unless there's a suggestion to act on.
 * `load` is injectable for tests.
 */
export function AdjustmentCard({
  actionableOnly = false,
  load = getWeeklyCheck,
  unit = "kg",
}: {
  actionableOnly?: boolean;
  load?: () => Promise<WeeklyCheck | null>;
  unit?: WeightUnit;
}) {
  const [check, setCheck] = useState<WeeklyCheck | null | undefined>(undefined);
  const [result, setResult] = useState<{ planId?: string; dismissed?: boolean; error?: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let alive = true;
    load()
      .then((c) => alive && setCheck(c))
      .catch(() => alive && setCheck(null));
    return () => {
      alive = false;
    };
  }, [load]);

  if (!check) return null;
  const actionable = check.status === "suggested" && check.deltaKcal !== 0;
  if (actionableOnly && (!actionable || result)) return null;

  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4" aria-labelledby="weekly-check-h">
      <h2 id="weekly-check-h" className="flex items-center gap-2 font-semibold">
        {check.deltaKcal < 0 ? <TrendingDown className="size-5 text-muted-foreground" aria-hidden /> : check.deltaKcal > 0 ? <TrendingUp className="size-5 text-muted-foreground" aria-hidden /> : <Scale className="size-5 text-muted-foreground" aria-hidden />}
        Weekly check
      </h2>
      {check.reason !== "not_enough_data" && (
        <p className="text-sm tabular-nums text-muted-foreground">
          Trend {fmt(check.observedKgPerWeek, unit)} {unit}/week · plan {fmt(check.plannedKgPerWeek, unit)} {unit}/week
        </p>
      )}
      <p className="text-sm">{check.explanation}</p>

      {result?.planId ? (
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
          New target saved.{" "}
          <Link href={`/plan/${result.planId}`} className="underline underline-offset-4">
            See your updated plan
          </Link>
        </p>
      ) : result?.dismissed ? (
        <p className="text-sm text-muted-foreground">Okay, no change this week.</p>
      ) : actionable ? (
        <>
          <div className="flex items-center gap-3 rounded-lg bg-muted/60 px-3 py-2 text-sm tabular-nums">
            <span className="text-muted-foreground">Daily target</span>
            <span className="ml-auto">
              {check.currentTarget.toLocaleString("en-US")} → <span className="font-semibold">{check.newTarget.toLocaleString("en-US")} kcal</span>
            </span>
          </div>
          {result?.error && (
            <p role="alert" className="text-sm text-destructive">
              {result.error}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              className="h-10 flex-1"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await applyAdjustment({ id: check.id });
                  setResult(r.ok ? { planId: r.planId } : { error: r.error });
                })
              }
            >
              Apply
            </Button>
            <Button
              variant="outline"
              className="h-10"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await dismissAdjustment({ id: check.id });
                  setResult({ dismissed: true });
                })
              }
            >
              Not now
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Applying saves a new plan version; your previous one is kept. {DISCLAIMER}</p>
        </>
      ) : null}
    </section>
  );
}
