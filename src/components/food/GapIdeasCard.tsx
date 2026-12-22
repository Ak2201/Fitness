import Link from "next/link";
import { ChevronRight, Lightbulb } from "lucide-react";
import { DISCLAIMER } from "@/lib/config";
import { MEAL_LABELS, type Meal } from "@/lib/food/nutrition";
import { gapLink, type GapResult } from "@/lib/food/suggest";

/** "Close the gap": up to three foods that fit what's left today. Each one opens Add food with it chosen. */
export function GapIdeasCard({ result, meal, date }: { result: GapResult; meal: Meal; date: string }) {
  const mealLabel = MEAL_LABELS[meal];
  return (
    <section aria-labelledby="gap-ideas-title" className="overflow-hidden rounded-3xl border bg-card">
      <div className="flex items-start gap-3 px-4 pt-3.5 pb-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand-text" aria-hidden>
          <Lightbulb className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="gap-ideas-title" className="font-semibold">
            Close the gap
          </h2>
          <p className="text-sm text-muted-foreground">{result.message}</p>
        </div>
      </div>
      {result.ideas.length > 0 && (
        <>
          <ul className="divide-y border-t">
            {result.ideas.map((idea) => (
              <li key={idea.key}>
                <Link
                  href={gapLink(idea, meal, date)}
                  aria-label={`Add ${idea.name}, ${idea.servingLabel}, to ${mealLabel}. ${idea.kcal} kcal, ${Math.round(idea.protein)} g protein.`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{idea.name}</p>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {idea.servingLabel} · {idea.kcal} kcal · {Math.round(idea.protein)} g protein
                    </p>
                    <p className="text-xs font-medium text-brand-text">{idea.why}</p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">
            Ideas for {mealLabel.toLowerCase()}, from your foods and our built-in list. Amounts are approximate. {DISCLAIMER}
          </p>
        </>
      )}
    </section>
  );
}
