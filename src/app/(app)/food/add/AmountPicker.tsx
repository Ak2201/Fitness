"use client";

import { ArrowLeft, ExternalLink } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { SourceBadge } from "@/components/food/SourceBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defaultSelection, MEAL_LABELS, totalsFor, unitOptions, type Meal } from "@/lib/food/nutrition";
import type { FoodItem } from "@/lib/food/types";
import { sourceUrl } from "@/lib/food/urls";
import { cn } from "@/lib/utils";
import { logFood } from "../actions";

interface Props {
  item: FoodItem;
  initial?: { unitLabel: string; quantity: number };
  date: string;
  meal: Meal;
  onBack: () => void;
  onLogged: () => void;
  /** Recipe editor: hand the chosen amount back instead of logging it. */
  onPick?: (pick: { unit: { label: string; gramsPerUnit: number | null; perUnit: { kcal: number; protein: number; carbs: number; fat: number } }; quantity: number }) => void;
}

/** Choose grams or a serving, see calories/macros update live, then add to the log. */
export function AmountPicker({ item, initial, date, meal, onBack, onLogged, onPick }: Props) {
  const options = useMemo(() => unitOptions(item), [item]);
  const start = useMemo(() => {
    const match = initial && options.find((o) => o.label === initial.unitLabel);
    return match ? { key: match.key, quantity: initial!.quantity } : defaultSelection(options);
  }, [initial, options]);

  const [unitKey, setUnitKey] = useState(start.key);
  const [qty, setQty] = useState(String(start.quantity));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const unit = options.find((o) => o.key === unitKey) ?? options[0];
  const quantity = Number(qty);
  const totals = unit && quantity > 0 ? totalsFor(unit.perUnit, quantity) : null;
  const link = sourceUrl(item.source, item.sourceId);

  const add = () => {
    if (onPick) {
      if (!(quantity > 0)) return setError("Enter an amount");
      return onPick({ unit: { label: unit.label, gramsPerUnit: unit.gramsPerUnit, perUnit: unit.perUnit }, quantity });
    }
    startTransition(async () => {
      setError(null);
      const r = await logFood({
        date,
        meal,
        source: item.source,
        sourceId: item.sourceId,
        name: item.name,
        brand: item.brand,
        note: item.note,
        unit: { label: unit.label, gramsPerUnit: unit.gramsPerUnit, perUnit: unit.perUnit, extraPerUnit: unit.extraPerUnit ?? null },
        quantity,
      });
      if (r.ok) onLogged();
      else setError(r.fieldErrors?.quantity ?? r.error);
    });
  };

  if (!unit) {
    return (
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">This food has no usable nutrition data.</p>
        <Button variant="outline" onClick={onBack}>Back</Button>
      </div>
    );
  }

  const isGrams = unit.key === "g";
  const step = isGrams ? 10 : 0.5;
  const bump = (d: number) => setQty(String(Math.max(step, Math.round(((Number(qty) || 0) + d) * 100) / 100)));

  return (
    <div className="grid gap-5">
      <button type="button" onClick={onBack} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to results
      </button>

      <div className="grid gap-4 rounded-3xl border bg-card p-4">
        <div>
          <h2 className="text-xl font-semibold">{item.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            <SourceBadge source={item.source} />
            {item.brand && <span>{item.brand}</span>}
            {item.note && <span>· {item.note}</span>}
            {link && (
              <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-4">
                Source <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </p>
        </div>

        <div className="text-center" aria-live="polite">
          <p className="text-5xl font-bold tabular-nums">{totals ? Math.round(totals.kcal) : "–"}</p>
          <p className="text-sm text-muted-foreground">kcal</p>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ["Protein", totals?.protein, "var(--viz-series-1)"],
            ["Carbs", totals?.carbs, "var(--viz-series-3)"],
            ["Fat", totals?.fat, "var(--viz-series-2)"],
          ].map(([label, value, color]) => (
            <div key={label as string} className="rounded-2xl bg-muted/60 py-2">
              <p className="text-lg font-semibold tabular-nums">{value === undefined ? "–" : `${value} g`}</p>
              <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
                <span aria-hidden className="size-2 rounded-full" style={{ background: color as string }} /> {label}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <Label id="unit-label">Serving</Label>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="unit-label">
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={unitKey === o.key}
              onClick={() => {
                setUnitKey(o.key);
                setQty(o.key === "g" ? "100" : "1");
              }}
              className={cn("h-9 rounded-full border px-3 text-sm font-medium", unitKey === o.key ? "border-brand bg-brand text-brand-foreground" : "bg-card hover:bg-muted")}
            >
              {o.key === "g" ? "grams" : o.gramsPerUnit && !/\d\s?g\b/.test(o.label) ? `${o.label} (${Math.round(o.gramsPerUnit)} g)` : o.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="qty">{isGrams ? "Grams" : "How many"}</Label>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" className="size-12 rounded-2xl text-xl" onClick={() => bump(-step)} aria-label="Less">
            −
          </Button>
          <Input id="qty" type="number" inputMode="decimal" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} className="h-12 flex-1 rounded-2xl text-center text-xl font-semibold tabular-nums" />
          <Button type="button" variant="outline" className="size-12 rounded-2xl text-xl" onClick={() => bump(step)} aria-label="More">
            +
          </Button>
        </div>
        {!isGrams && (
          <div className="flex gap-1.5">
            {[0.5, 1, 1.5, 2, 3].map((n) => (
              <button key={n} type="button" onClick={() => setQty(String(n))} className={cn("h-8 flex-1 rounded-lg border text-sm tabular-nums", Number(qty) === n ? "border-brand text-brand-text" : "text-muted-foreground hover:bg-muted")}>
                {n === 0.5 ? "½" : n === 1.5 ? "1½" : n}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button className="h-12 bg-brand text-base font-semibold text-brand-foreground hover:bg-brand/90" onClick={add} disabled={pending || !totals}>
        {onPick ? "Add to recipe" : pending ? "Adding…" : `Add to ${MEAL_LABELS[meal]}`}
      </Button>
    </div>
  );
}
