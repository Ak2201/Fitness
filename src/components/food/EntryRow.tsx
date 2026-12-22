"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteEntry, updateEntryQuantity } from "@/app/(app)/food/actions";
import { Sheet } from "@/components/workout/Sheet";
import { Button } from "@/components/ui/button";
import { Chip, chipRowWrap } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { formatQuantity, MEAL_LABELS, MEALS, type Meal } from "@/lib/food/nutrition";
import { SourceBadge } from "./SourceBadge";
import { caption, errorText, rowSurface } from "./surfaces";

export interface EntryView {
  id: string;
  meal: string;
  name: string;
  brand: string | null;
  note: string | null;
  source: string;
  source_url: string | null;
  quantity: number;
  unit: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  /** Per one unit; null when the source didn't say (and for logs made before Phase 11). */
  unit_fiber_g?: number | null;
  unit_sugar_g?: number | null;
  unit_sodium_mg?: number | null;
}

const amountText = (quantity: number, unit: string) => (unit === "g" ? `${formatQuantity(quantity)} g` : `${formatQuantity(quantity)} × ${unit}`);
const extraTotal = (perUnit: number | null | undefined, quantity: number, dp = 1) =>
  perUnit === null || perUnit === undefined ? null : Math.round(perUnit * quantity * 10 ** dp) / 10 ** dp;

/** One logged food. Tap for full nutrition, to change the amount or meal, or to delete it. */
export function EntryRow({ entry }: { entry: EntryView }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(entry.quantity);
  const [meal, setMeal] = useState<Meal>((MEALS as readonly string[]).includes(entry.meal) ? (entry.meal as Meal) : "lunch");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Shown numbers scale live with the amount; the server recalculates from the stored snapshot on save.
  const k = entry.quantity > 0 ? qty / entry.quantity : 1;
  const step = entry.unit === "g" ? 10 : 0.5;

  const save = () =>
    start(async () => {
      const r = await updateEntryQuantity({ id: entry.id, quantity: qty, ...(meal !== entry.meal ? { meal } : {}) });
      if (r.ok) {
        setOpen(false);
        setError(null);
        router.refresh();
      } else setError(r.error);
    });
  const remove = () =>
    start(async () => {
      const r = await deleteEntry({ id: entry.id });
      if (r.ok) {
        setOpen(false);
        router.refresh();
      } else setError(r.error);
    });

  const rows: [string, string][] = [
    ["Protein", `${Math.round(entry.protein_g * k * 10) / 10} g`],
    ["Carbs", `${Math.round(entry.carbs_g * k * 10) / 10} g`],
    ["Fat", `${Math.round(entry.fat_g * k * 10) / 10} g`],
    ["Fibre", extraTotal(entry.unit_fiber_g, qty) === null ? "–" : `${extraTotal(entry.unit_fiber_g, qty)} g`],
    ["Sugar", extraTotal(entry.unit_sugar_g, qty) === null ? "–" : `${extraTotal(entry.unit_sugar_g, qty)} g`],
    ["Sodium", extraTotal(entry.unit_sodium_mg, qty, 0) === null ? "–" : `${extraTotal(entry.unit_sodium_mg, qty, 0)} mg`],
  ];

  return (
    <li>
      <button
        type="button"
        onClick={() => {
          setQty(entry.quantity);
          setOpen(true);
        }}
        className={rowSurface}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] leading-5 font-medium">{entry.name}</p>
          <p className={`${caption} flex flex-wrap items-center gap-x-1.5 gap-y-0.5`}>
            <span>{amountText(entry.quantity, entry.unit)}</span>
            {entry.brand && <span>· {entry.brand}</span>}
            <SourceBadge source={entry.source} />
          </p>
        </div>
        <p className="shrink-0 text-sm font-semibold tabular-nums">{Math.round(entry.calories)} kcal</p>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title={entry.name} description={[entry.brand, entry.note].filter(Boolean).join(" · ") || undefined}>
        <div className="grid gap-4">
          <div className="flex items-baseline justify-between gap-3">
            <p>
              <span className="type-hero">{Math.round(entry.calories * k)}</span> <span className="type-unit">kcal</span>
            </p>
            <SourceBadge source={entry.source} />
          </div>
          <dl className="grid grid-cols-3 gap-2">
            {rows.map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-xl bg-surface-2 px-3 py-2">
                <dt className={caption}>{label}</dt>
                <dd className="truncate text-[15px] leading-5 font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="grid gap-1.5">
            <p className="text-sm font-medium">Amount ({entry.unit === "g" ? "grams" : entry.unit})</p>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="icon-lg" onClick={() => setQty((q) => Math.max(step, Math.round((q - step) * 100) / 100))} aria-label="Less">
                <Minus aria-hidden />
              </Button>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                aria-label={`Amount of ${entry.name}`}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="flex-1 text-center text-lg font-semibold tabular-nums"
              />
              <Button type="button" variant="outline" size="icon-lg" onClick={() => setQty((q) => Math.round((q + step) * 100) / 100)} aria-label="More">
                <Plus aria-hidden />
              </Button>
            </div>
          </div>

          <div className="grid gap-1.5" role="group" aria-label="Meal">
            <p className="text-sm font-medium">Meal</p>
            <div className={chipRowWrap}>
              {MEALS.map((m) => (
                <Chip key={m} selected={meal === m} onClick={() => setMeal(m)}>
                  {MEAL_LABELS[m]}
                </Chip>
              ))}
            </div>
          </div>

          {entry.source_url && (
            <a href={entry.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-fit items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
              View source
            </a>
          )}
          {error && (
            <p role="alert" className={errorText}>
              {error}
            </p>
          )}
          <div className="flex gap-3">
            <Button type="button" variant="destructive" size="icon-lg" onClick={remove} disabled={pending} aria-label={`Delete ${entry.name}`}>
              <Trash2 aria-hidden />
            </Button>
            <Button type="button" size="lg" className="flex-1" onClick={save} disabled={pending || !(qty > 0)}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </Sheet>
    </li>
  );
}
