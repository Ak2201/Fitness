import Link from "next/link";
import { ChevronRight, Lightbulb } from "lucide-react";
import { IconTile } from "@/components/ui/icon-tile";
import { DISCLAIMER } from "@/lib/config";
import { MEAL_LABELS, type Meal } from "@/lib/food/nutrition";
import { gapLink, type GapResult } from "@/lib/food/suggest";
import { cn } from "@/lib/utils";
import { caption, cardSurface, rowSurface } from "./surfaces";

/** "Close the gap": up to three foods that fit what's left today. Each one opens Add food with it chosen. */
export function GapIdeasCard({ result, meal, date }: { result: GapResult; meal: Meal; date: string }) {
  const mealLabel = MEAL_LABELS[meal];
  return (
    <section aria-labelledby="gap-ideas-title" className={cn(cardSurface, "overflow-hidden")}>
      <div className="flex items-start gap-3 p-4">
        <IconTile tone="brand" size="lg">
          <Lightbulb />
        </IconTile>
        <div className="min-w-0 flex-1">
          <h2 id="gap-ideas-title" className="text-base font-semibold">
            Close the gap
          </h2>
          <p className="text-sm text-muted-foreground">{result.message}</p>
        </div>
      </div>
      {result.ideas.length > 0 && (
        <>
          <ul className="divide-y divide-border/70 border-t border-border/70">
            {result.ideas.map((idea) => (
              <li key={idea.key}>
                <Link
                  href={gapLink(idea, meal, date)}
                  aria-label={`Add ${idea.name}, ${idea.servingLabel}, to ${mealLabel}. ${idea.kcal} kcal, ${Math.round(idea.protein)} g protein.`}
                  className={rowSurface}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] leading-5 font-medium">{idea.name}</p>
                    <p className={cn(caption, "tabular-nums")}>
                      {idea.servingLabel} · {idea.kcal} kcal · {Math.round(idea.protein)} g protein
                    </p>
                    <p className="text-[13px] leading-[18px] font-medium text-success-text">{idea.why}</p>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          <p className={cn(caption, "border-t border-border/70 px-4 py-3")}>
            Ideas for {mealLabel.toLowerCase()}, from your foods and our built-in list. Amounts are approximate. {DISCLAIMER}
          </p>
        </>
      )}
    </section>
  );
}
