"use client";

import { Copy, MoreHorizontal, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { copyFood, saveMealFromLog } from "@/app/(app)/food/actions";
import { Sheet } from "@/components/workout/Sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MEAL_LABELS, type Meal } from "@/lib/food/nutrition";

/** ⋯ on a meal: save it as a reusable meal, copy it to today, or copy the previous day's meal here. */
export function MealMenu({
  date,
  today,
  previousDate,
  meal,
  count,
  previousCount,
}: {
  date: string;
  today: string;
  previousDate: string;
  meal: Meal;
  /** Items logged in this meal on this day. */
  count: number;
  /** Items in the same meal the day before. */
  previousCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState(`My ${MEAL_LABELS[meal].toLowerCase()}`);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const label = MEAL_LABELS[meal];
  const canCopyToToday = count > 0 && date !== today;
  const canCopyIn = previousCount > 0;
  if (count === 0 && !canCopyIn) return null;

  const run = (fn: () => Promise<{ ok: boolean; error?: string; count?: number }>, success: (n: number) => string) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        setMessage({ ok: true, text: success(r.count ?? 0) });
        setNaming(false);
        router.refresh();
      } else setMessage({ ok: false, text: r.error ?? "Something went wrong." });
    });
  const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setMessage(null);
          setNaming(false);
          setOpen(true);
        }}
        className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted"
        aria-label={`More for ${label}`}
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        {message && (
          <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-emerald-700 dark:text-emerald-400" : "text-sm text-destructive"}>
            {message.text}
          </p>
        )}
        {naming ? (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => saveMealFromLog({ date, meal, name }), (n) => `Saved "${name.trim()}" (${items(n)}). Find it under Add food → Meals.`);
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor={`meal-name-${meal}`}>Name</Label>
              <Input id={`meal-name-${meal}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="h-11 text-base" autoFocus />
            </div>
            <Button type="submit" className="h-11" disabled={pending || name.trim() === ""}>
              {pending ? "Saving…" : `Save ${items(count)}`}
            </Button>
          </form>
        ) : (
          <div className="grid gap-1">
            {count > 0 && (
              <button type="button" className="flex h-12 items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-muted" onClick={() => setNaming(true)}>
                <Save className="size-5" aria-hidden /> Save as a meal
              </button>
            )}
            {canCopyToToday && (
              <button
                type="button"
                disabled={pending}
                className="flex h-12 items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-muted"
                onClick={() => run(() => copyFood({ fromDate: date, toDate: today, meal }), (n) => `Copied ${items(n)} to today's ${label.toLowerCase()}.`)}
              >
                <Copy className="size-5" aria-hidden /> Copy to today
              </button>
            )}
            {canCopyIn && (
              <button
                type="button"
                disabled={pending}
                className="flex h-12 items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-muted"
                onClick={() => run(() => copyFood({ fromDate: previousDate, toDate: date, meal }), (n) => `Copied ${items(n)} from the day before.`)}
              >
                <Copy className="size-5" aria-hidden /> Copy the day before&apos;s {label.toLowerCase()} ({items(previousCount)})
              </button>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
