import Link from "next/link";
import { Apple, Cookie, Moon, Plus, Sun, Sunrise, type LucideIcon } from "lucide-react";
import { MEAL_LABELS, type Meal } from "@/lib/food/nutrition";
import { cn } from "@/lib/utils";
import { EntryRow, type EntryView } from "./EntryRow";

const ICONS: Record<Meal, LucideIcon> = { breakfast: Sunrise, morning_snack: Apple, lunch: Sun, evening_snack: Cookie, dinner: Moon };

/** One meal: what's eaten against its share of the day, the foods, and a big + to add. */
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
    <section aria-labelledby={`meal-${meal}`} className="overflow-hidden rounded-3xl border bg-card">
      <div className="flex items-center gap-3 px-4 pt-3.5 pb-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand-text" aria-hidden>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`meal-${meal}`} className="font-semibold">
            {MEAL_LABELS[meal]}
          </h2>
          <p className={cn("text-sm tabular-nums", over ? "text-destructive" : "text-muted-foreground")}>
            {budget !== null ? `${eaten} of ${budget} kcal` : `${eaten} kcal`}
          </p>
        </div>
        {menu}
        <Link
          href={`/food/add?meal=${meal}&date=${date}`}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground shadow-sm transition-transform active:scale-95"
          aria-label={`Add food to ${MEAL_LABELS[meal]}`}
        >
          <Plus className="size-5" strokeWidth={2.5} aria-hidden />
        </Link>
      </div>
      {budget !== null && (
        <div className="mx-4 mb-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className={cn("h-full rounded-full transition-[width] duration-500", over ? "bg-destructive" : "bg-brand")} style={{ width: `${progress * 100}%` }} />
        </div>
      )}
      {entries.length > 0 && (
        <ul className="divide-y border-t">
          {entries.map((e) => (
            <EntryRow key={e.id} entry={e} />
          ))}
        </ul>
      )}
    </section>
  );
}
