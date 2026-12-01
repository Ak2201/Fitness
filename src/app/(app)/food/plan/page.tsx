import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, ChevronLeft, CircleAlert, Shuffle } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { DISCLAIMER } from "@/lib/config";
import { dayLabel, resolveDayParam } from "@/lib/food/dates";
import { MEAL_LABELS } from "@/lib/food/nutrition";
import { getPlanView } from "@/lib/food/plan.server";
import { addDays } from "@/lib/nutrition";
import { getUserToday } from "@/lib/time/server";
import { cn } from "@/lib/utils";
import { LogPlanButton } from "./LogPlanButton";

export const metadata: Metadata = { title: "Meal plan" };
const KIND_LABEL = { past_meal: "You've had this", saved_meal: "Saved meal", recipe: "Recipe" } as const;

export default function PlanPage({ searchParams }: PageProps<"/food/plan">) {
  return (
    <div className="grid gap-5">
      <Link href="/food" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Food
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Meal plan</h1>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <PlanContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PlanContent({ searchParams }: { searchParams: PageProps<"/food/plan">["searchParams"] }) {
  const [{ supabase, userId }, today, params] = await Promise.all([requireUser(), getUserToday(), searchParams]);
  const tomorrow = addDays(today, 1);
  const date = resolveDayParam(params.date, today) === tomorrow ? tomorrow : today;
  const rank = Math.min(50, Math.max(0, Number.parseInt(String(params.rank ?? "0"), 10) || 0));
  const v = await getPlanView(supabase, userId, date, rank);

  const dayTabs = (
    <div role="group" aria-label="Day" className="flex gap-1 rounded-lg bg-muted p-0.5 text-sm">
      {[today, tomorrow].map((d) => (
        <Link key={d} href={`/food/plan?date=${d}`} aria-current={d === date ? "page" : undefined} className={cn("flex-1 rounded-md px-3 py-1.5 text-center font-medium", d === date ? "bg-background shadow-sm" : "text-muted-foreground")}>
          {dayLabel(d, today)}
        </Link>
      ))}
    </div>
  );

  if (v.status === "no_plan") {
    return (
      <p className="text-sm text-muted-foreground">
        <Link href="/onboarding" className="underline">
          Set up your plan
        </Link>{" "}
        to get meal plans.
      </p>
    );
  }

  return (
    <>
      {dayTabs}
      <p className="text-sm text-muted-foreground">
        Built from meals you&apos;ve eaten, your saved meals and recipes, to fit your {v.target.kcal.toLocaleString("en-US")} kcal and {v.target.protein} g protein
        {v.logged.kcal > 0 ? ` (${v.remaining.kcal.toLocaleString("en-US")} kcal and ${v.remaining.protein} g protein left after what you've logged)` : ""}.
      </p>

      {v.status === "done" && (
        <p className="rounded-xl border bg-card p-4 text-sm">
          {v.openSlots.length === 0 ? "Every meal is logged for this day." : "You're at your target for this day. Nothing more to plan."}
        </p>
      )}
      {v.status === "no_candidates" && (
        <div className="grid gap-2 rounded-xl border border-dashed p-4 text-sm">
          <p className="font-medium">Not enough to plan with yet</p>
          <p className="text-muted-foreground">
            Plans use meals you&apos;ve logged before, saved meals and recipes for {v.openSlots.map((s) => MEAL_LABELS[s].toLowerCase()).join(", ")}. Log a few days of
            food, or{" "}
            <Link href="/food/recipes/new" className="underline">
              add a recipe
            </Link>
            .
          </p>
        </div>
      )}

      {v.plan && (
        <>
          <ul className="grid gap-2">
            {v.plan.picks.map((p) => (
              <li key={p.slot} className="rounded-xl border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">{MEAL_LABELS[p.slot]}</p>
                <p className="mt-0.5 font-medium">
                  {p.candidate.name}
                  {p.portion !== 1 && <span className="text-muted-foreground"> × {p.portion}</span>}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  {Math.round(p.macros.kcal)} kcal · P {Math.round(p.macros.protein)} g · C {Math.round(p.macros.carbs)} g · F {Math.round(p.macros.fat)} g · {KIND_LABEL[p.candidate.kind]}
                </p>
              </li>
            ))}
          </ul>

          <div className={cn("flex gap-2 rounded-xl border p-3 text-sm", v.plan.onTarget ? "border-emerald-500/40 bg-emerald-500/5" : "border-amber-500/40 bg-amber-500/5")} role="status">
            {v.plan.onTarget ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />}
            <div>
              <p className="font-medium tabular-nums">
                {v.plan.totals.kcal.toLocaleString("en-US")} kcal · {Math.round(v.plan.totals.protein)} g protein
              </p>
              <p className="text-muted-foreground">{v.plan.note}</p>
            </div>
          </div>

          <div className="flex gap-2">
            <Link href={`/food/plan?date=${date}&rank=${rank + 1}`} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-lg border text-sm font-medium" aria-label="Shuffle: show another plan">
              <Shuffle className="size-4" aria-hidden /> Shuffle
            </Link>
            <LogPlanButton date={date} picks={v.plan.picks.map((p) => ({ slot: p.slot, kind: p.candidate.kind, ref: p.candidate.ref, portion: p.portion }))} />
          </div>
        </>
      )}
      <p className="text-center text-xs text-muted-foreground">{DISCLAIMER}</p>
    </>
  );
}
