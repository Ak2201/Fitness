"use client";

import { ChevronLeft, ExternalLink, Minus, Plus } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { SourceBadge } from "@/components/food/SourceBadge";
import { caption, cardSurface, choiceTile, errorText } from "@/components/food/surfaces";
import { Button } from "@/components/ui/button";
import { chipClasses, chipRowWrap } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatGrid, StatTile } from "@/components/ui/stat";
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
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
      </div>
    );
  }

  const isGrams = unit.key === "g";
  const step = isGrams ? 10 : 0.5;
  const bump = (d: number) => setQty(String(Math.max(step, Math.round(((Number(qty) || 0) + d) * 100) / 100)));

  const dot = (color: string) => <span aria-hidden className={cn("size-2 shrink-0 rounded-full", color)} />;
  const grams = (value: number | undefined) => (value === undefined ? "–" : value);

  return (
    <div className="grid gap-3">
      <Button type="button" variant="ghost" onClick={onBack} className="-ml-2 w-fit gap-1 px-2 text-sm font-medium text-muted-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Back to results
      </Button>

      <div className={cn(cardSurface, "grid gap-5 p-4")}>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{item.name}</h2>
          <p className={cn(caption, "mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5")}>
            <SourceBadge source={item.source} />
            {item.brand && <span>{item.brand}</span>}
            {item.note && <span>· {item.note}</span>}
            {link && (
              <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-4 hover:text-foreground">
                Source <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </p>
        </div>

        <div className="grid gap-1.5">
          <Label id="unit-label">Serving</Label>
          <div className={chipRowWrap} role="radiogroup" aria-labelledby="unit-label">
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
                className={cn(chipClasses({ selected: unitKey === o.key }), "h-auto min-h-9 max-w-full shrink py-1.5 text-left")}
              >
                {o.key === "g" ? "grams" : o.gramsPerUnit && !/\d\s?g\b/.test(o.label) ? `${o.label} (${Math.round(o.gramsPerUnit)} g)` : o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="qty">{isGrams ? "Grams" : "How many"}</Label>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="icon-lg" onClick={() => bump(-step)} aria-label="Less">
              <Minus aria-hidden />
            </Button>
            <Input id="qty" type="number" inputMode="decimal" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} className="flex-1 text-center text-xl font-semibold tabular-nums" />
            <Button type="button" variant="outline" size="icon-lg" onClick={() => bump(step)} aria-label="More">
              <Plus aria-hidden />
            </Button>
          </div>
          {!isGrams && (
            <div className="flex gap-1.5 py-1">
              {[0.5, 1, 1.5, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setQty(String(n))}
                  className={cn("relative h-9 min-w-0 flex-1 rounded-lg text-sm font-medium tabular-nums after:absolute after:-inset-y-1 after:inset-x-0", choiceTile(Number(qty) === n))}
                >
                  {n === 0.5 ? "½" : n === 1.5 ? "1½" : n}
                </button>
              ))}
            </div>
          )}
        </div>

        <div aria-live="polite">
          <StatGrid cols={4}>
            <StatTile label="kcal" value={totals ? Math.round(totals.kcal) : "–"} />
            <StatTile label="Protein" icon={dot("bg-macro-protein")} value={grams(totals?.protein)} unit={totals ? "g" : undefined} />
            <StatTile label="Carbs" icon={dot("bg-macro-carbs")} value={grams(totals?.carbs)} unit={totals ? "g" : undefined} />
            <StatTile label="Fat" icon={dot("bg-macro-fat")} value={grams(totals?.fat)} unit={totals ? "g" : undefined} />
          </StatGrid>
        </div>

        {error && (
          <p role="alert" className={errorText}>
            {error}
          </p>
        )}

        <Button size="lg" className="w-full" onClick={add} disabled={pending || !totals}>
          {onPick ? "Add to recipe" : pending ? "Adding…" : `Add to ${MEAL_LABELS[meal]}`}
        </Button>
      </div>
    </div>
  );
}
