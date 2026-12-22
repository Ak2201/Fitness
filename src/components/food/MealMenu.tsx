"use client";

import { Copy, MoreHorizontal, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { copyFood, saveMealFromLog } from "@/app/(app)/food/actions";
import { Sheet } from "@/components/workout/Sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListGroup } from "@/components/ui/list";
import { StatusMessage } from "@/components/ui/status";
import { MEAL_LABELS, type Meal } from "@/lib/food/nutrition";
import { cn } from "@/lib/utils";
import { rowSurface } from "./surfaces";

const menuRow = cn(rowSurface, "text-[15px] leading-5 font-medium disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-[18px] [&_svg]:shrink-0 [&_svg]:text-muted-foreground");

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
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => {
          setMessage(null);
          setNaming(false);
          setOpen(true);
        }}
        className="text-muted-foreground"
        aria-label={`More for ${label}`}
      >
        <MoreHorizontal aria-hidden />
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        {message && (
          <StatusMessage tone={message.ok ? "success" : "error"} role={message.ok ? "status" : "alert"} className="rounded-xl">
            {message.text}
          </StatusMessage>
        )}
        {naming ? (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => saveMealFromLog({ date, meal, name }), (n) => `Saved "${name.trim()}" (${items(n)}). Find it under Add food → Meals.`);
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor={`meal-name-${meal}`}>Name</Label>
              <Input id={`meal-name-${meal}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
            </div>
            <Button type="submit" size="lg" disabled={pending || name.trim() === ""}>
              {pending ? "Saving…" : `Save ${items(count)}`}
            </Button>
          </form>
        ) : (
          <ListGroup flat>
            {count > 0 && (
              <li>
                <button type="button" className={menuRow} onClick={() => setNaming(true)}>
                  <Save aria-hidden /> Save as a meal
                </button>
              </li>
            )}
            {canCopyToToday && (
              <li>
                <button
                  type="button"
                  disabled={pending}
                  className={menuRow}
                  onClick={() => run(() => copyFood({ fromDate: date, toDate: today, meal }), (n) => `Copied ${items(n)} to today's ${label.toLowerCase()}.`)}
                >
                  <Copy aria-hidden /> Copy to today
                </button>
              </li>
            )}
            {canCopyIn && (
              <li>
                <button
                  type="button"
                  disabled={pending}
                  className={menuRow}
                  onClick={() => run(() => copyFood({ fromDate: previousDate, toDate: date, meal }), (n) => `Copied ${items(n)} from the day before.`)}
                >
                  <Copy aria-hidden />
                  <span className="min-w-0">
                    Copy the day before&apos;s {label.toLowerCase()} ({items(previousCount)})
                  </span>
                </button>
              </li>
            )}
          </ListGroup>
        )}
      </Sheet>
    </>
  );
}
