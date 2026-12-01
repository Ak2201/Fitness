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
        unit: { label: unit.label, gramsPerUnit: unit.gramsPerUnit, perUnit: unit.perUnit },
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

  return (
    <div className="grid gap-5">
      <button type="button" onClick={onBack} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back to results
      </button>

      <div>
        <h2 className="text-xl font-semibold">{item.name}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          {item.brand && <span>{item.brand}</span>}
          {item.note && <span>· {item.note}</span>}
          <SourceBadge source={item.source} />
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-4">
              Source <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </p>
      </div>

      <div className="grid grid-cols-[1fr_1.4fr] gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="qty">Amount</Label>
          <Input id="qty" type="number" inputMode="decimal" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} className="h-11 text-base" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="unit">Unit</Label>
          <select
            id="unit"
            value={unitKey}
            onChange={(e) => {
              const next = options.find((o) => o.key === e.target.value)!;
              setUnitKey(next.key);
              setQty(next.key === "g" ? "100" : "1");
            }}
            className="h-11 w-full rounded-lg border border-input bg-background px-3 text-base"
          >
            {options.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 rounded-xl bg-muted/60 p-3 text-center" aria-live="polite">
        {[
          ["kcal", totals?.kcal],
          ["Protein", totals?.protein],
          ["Carbs", totals?.carbs],
          ["Fat", totals?.fat],
        ].map(([label, value]) => (
          <div key={label as string}>
            <p className="text-lg font-semibold tabular-nums">{value === undefined ? "–" : label === "kcal" ? Math.round(value as number) : value}</p>
            <p className="text-xs text-muted-foreground">{label === "kcal" ? "kcal" : `${label} g`}</p>
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button className="h-12" onClick={add} disabled={pending || !totals}>
        {onPick ? "Add to recipe" : pending ? "Adding…" : `Add to ${MEAL_LABELS[meal]}`}
      </Button>
    </div>
  );
}
