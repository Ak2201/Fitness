"use client";

import { bodyWeightDelta, type WeightUnit } from "@/lib/units";
import { CircleAlert, Scale, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { applyAdjustment, dismissAdjustment, getWeeklyCheck, type WeeklyCheck } from "@/app/(app)/progress/adjustActions";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";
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

  const Icon = check.deltaKcal < 0 ? TrendingDown : check.deltaKcal > 0 ? TrendingUp : Scale;

  return (
    <section className="grid gap-3 rounded-xl bg-brand-soft p-4 text-sm text-foreground" aria-labelledby="weekly-check-h">
      <h2 id="weekly-check-h" className="flex items-center gap-2 text-base font-semibold">
        <Icon className="size-[18px] shrink-0 text-brand-text" aria-hidden />
        Weekly check
      </h2>
      {check.reason !== "not_enough_data" && (
        <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
          Trend {fmt(check.observedKgPerWeek, unit)} {unit}/week · plan {fmt(check.plannedKgPerWeek, unit)} {unit}/week
        </p>
      )}
      <p className="text-sm">{check.explanation}</p>

      {result?.planId ? (
        <StatusMessage tone="success">
          New target saved.{" "}
          <Link href={`/plan/${result.planId}`} className="underline underline-offset-4">
            See your updated plan
          </Link>
        </StatusMessage>
      ) : result?.dismissed ? (
        <p className="text-sm text-muted-foreground">Okay, no change this week.</p>
      ) : actionable ? (
        <>
          <div className="flex items-center gap-3 rounded-lg bg-card px-3 py-2.5 text-sm tabular-nums">
            <span className="text-muted-foreground">Daily target</span>
            <span className="ml-auto text-right">
              {check.currentTarget.toLocaleString("en-US")} → <span className="font-semibold">{check.newTarget.toLocaleString("en-US")} kcal</span>
            </span>
          </div>
          {result?.error && (
            <p role="alert" className="flex items-start gap-1 text-[13px] leading-[18px] font-medium text-danger-text">
              <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {result.error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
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
            <Button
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
          </div>
          <p className="text-[13px] leading-[18px] text-muted-foreground">Applying saves a new plan version; your previous one is kept. {DISCLAIMER}</p>
        </>
      ) : null}
    </section>
  );
}
