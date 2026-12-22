import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, CircleAlert, Shuffle } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { caption, cardSurface } from "@/components/food/surfaces";
import { PageHeader } from "@/components/layout/PageHeader";
import { StickyActionBar } from "@/components/layout/StickyActionBar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Meal plan" back={{ href: "/food", label: "Food" }} />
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
    <div role="group" aria-label="Day" className={segmentedList}>
      {[today, tomorrow].map((d) => (
        <Link key={d} href={`/food/plan?date=${d}`} aria-current={d === date ? "page" : undefined} className={segmentedItem(d === date)}>
          <span className="truncate">{dayLabel(d, today)}</span>
        </Link>
      ))}
    </div>
  );

  if (v.status === "no_plan") {
    return (
      <p className="text-sm text-muted-foreground">
        <Link href="/onboarding" className="font-medium text-brand-text underline underline-offset-4">
          Set up your plan
        </Link>{" "}
        to get meal plans.
      </p>
    );
  }

  return (
    <>
      {dayTabs}
      <p className={caption}>
        Built from meals you&apos;ve eaten, your saved meals and recipes, to fit your {v.target.kcal.toLocaleString("en-US")} kcal and {v.target.protein} g protein
        {v.logged.kcal > 0 ? ` (${v.remaining.kcal.toLocaleString("en-US")} kcal and ${v.remaining.protein} g protein left after what you've logged)` : ""}.
      </p>

      {v.status === "done" && (
        <p className={cn(cardSurface, "p-4 text-sm")}>
          {v.openSlots.length === 0 ? "Every meal is logged for this day." : "You're at your target for this day. Nothing more to plan."}
        </p>
      )}
      {v.status === "no_candidates" && (
        <Card variant="outline" className="gap-1 p-4">
          <p className="text-[15px] leading-5 font-medium">Not enough to plan with yet</p>
          <p className="text-muted-foreground">
            Plans use meals you&apos;ve logged before, saved meals and recipes for {v.openSlots.map((s) => MEAL_LABELS[s].toLowerCase()).join(", ")}. Log a few days of
            food, or{" "}
            <Link href="/food/recipes/new" className="font-medium text-brand-text underline underline-offset-4">
              add a recipe
            </Link>
            .
          </p>
        </Card>
      )}

      {v.plan && (
        <>
          <ul className="grid gap-3">
            {v.plan.picks.map((p) => (
              <li key={p.slot} className={cn(cardSurface, "grid gap-1 p-4")}>
                <p className="type-overline text-muted-foreground">{MEAL_LABELS[p.slot]}</p>
                <p className="text-[15px] leading-5 font-medium">
                  {p.candidate.name}
                  {p.portion !== 1 && <span className="text-muted-foreground"> × {p.portion}</span>}
                </p>
                <p className={cn(caption, "tabular-nums")}>
                  {Math.round(p.macros.kcal)} kcal · P {Math.round(p.macros.protein)} g · C {Math.round(p.macros.carbs)} g · F {Math.round(p.macros.fat)} g · {KIND_LABEL[p.candidate.kind]}
                </p>
              </li>
            ))}
          </ul>

          <Alert variant={v.plan.onTarget ? "success" : "warning"} role="status">
            {v.plan.onTarget ? <CheckCircle2 aria-hidden /> : <CircleAlert aria-hidden />}
            <AlertTitle className="tabular-nums">
              {v.plan.totals.kcal.toLocaleString("en-US")} kcal · {Math.round(v.plan.totals.protein)} g protein
            </AlertTitle>
            <AlertDescription>{v.plan.note}</AlertDescription>
          </Alert>
        </>
      )}
      <p className="text-center text-[13px] leading-[18px] text-muted-foreground">{DISCLAIMER}</p>
      {v.plan && (
        <StickyActionBar>
          <Link href={`/food/plan?date=${date}&rank=${rank + 1}`} className={buttonVariants({ variant: "outline", size: "lg" })} aria-label="Shuffle: show another plan">
            <Shuffle aria-hidden /> Shuffle
          </Link>
          <LogPlanButton date={date} picks={v.plan.picks.map((p) => ({ slot: p.slot, kind: p.candidate.kind, ref: p.candidate.ref, portion: p.portion }))} />
        </StickyActionBar>
      )}
    </>
  );
}
