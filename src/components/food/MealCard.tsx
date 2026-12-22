import Link from "next/link";
import { Apple, Cookie, Moon, Plus, Sun, Sunrise, type LucideIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { ProgressBar } from "@/components/ui/progress";
import { MEAL_LABELS, type Meal } from "@/lib/food/nutrition";
import { cn } from "@/lib/utils";
import { EntryRow, type EntryView } from "./EntryRow";
import { cardSurface } from "./surfaces";

const ICONS: Record<Meal, LucideIcon> = { breakfast: Sunrise, morning_snack: Apple, lunch: Sun, evening_snack: Cookie, dinner: Moon };

/** One meal: what's eaten against its share of the day, the foods, and a + to add. */
export function MealCard({
  meal,
  date,
  entries,
  budget,
  menu,
}: {
  meal: Meal;
  date: string;
  entries: EntryView[];
  /** Suggested kcal for this meal, or null without a plan. */
  budget: number | null;
  menu: React.ReactNode;
}) {
  const Icon = ICONS[meal];
  const eaten = Math.round(entries.reduce((t, e) => t + e.calories, 0));
  const progress = budget ? Math.min(1, eaten / budget) : 0;
  const over = budget !== null && eaten > budget * 1.1;
  return (
    <section aria-labelledby={`meal-${meal}`} className={cn(cardSurface, "overflow-hidden")}>
      <div className="flex min-h-16 items-center gap-3 py-2.5 pr-2.5 pl-4">
        <IconTile>
          <Icon />
        </IconTile>
        <div className="min-w-0 flex-1">
          <h2 id={`meal-${meal}`} className="truncate text-base font-semibold">
            {MEAL_LABELS[meal]}
          </h2>
          <p className={cn("text-[13px] leading-[18px] tabular-nums", over ? "font-medium text-warning-text" : "text-muted-foreground")}>
            {budget !== null ? `${eaten} of ${budget} kcal` : `${eaten} kcal`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {menu}
          <Link href={`/food/add?meal=${meal}&date=${date}`} className={buttonVariants({ variant: "tonal", size: "icon" })} aria-label={`Add food to ${MEAL_LABELS[meal]}`}>
            <Plus className="size-5" aria-hidden />
          </Link>
        </div>
      </div>
      {budget !== null && entries.length > 0 && <ProgressBar decorative size="sm" value={progress} tone={over ? "warning" : "brand"} className="mx-4 mb-3" />}
      {entries.length > 0 && (
        <ul className="divide-y divide-border/70 border-t border-border/70">
          {entries.map((e) => (
            <EntryRow key={e.id} entry={e} />
          ))}
        </ul>
      )}
    </section>
  );
}
