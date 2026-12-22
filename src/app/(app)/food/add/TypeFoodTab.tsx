"use client";

import { Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { SourceBadge } from "@/components/food/SourceBadge";
import { caption, cardSurface, errorText } from "@/components/food/surfaces";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { MatchedItem } from "@/lib/ai/parseFood";
import { MEAL_LABELS, totalsFor, unitOptions, type Meal } from "@/lib/food/nutrition";
import type { FoodItem } from "@/lib/food/types";
import { cn } from "@/lib/utils";
import { logFood } from "../actions";

interface Row {
  id: number;
  label: string;
  food: FoodItem | null;
  alternatives: FoodItem[];
  unitKey: string;
  qty: string;
  estimated: boolean;
}

function toRows(items: MatchedItem[]): Row[] {
  return items.map((m, i) => ({
    id: i,
    label: m.parsed.quantity === 1 && !m.parsed.unit ? m.parsed.name : `${m.parsed.quantity} ${m.parsed.unit} ${m.parsed.name}`.replace(/\s+/g, " "),
    food: m.best,
    alternatives: m.alternatives,
    unitKey: m.choice?.key ?? "g",
    qty: String(m.choice?.quantity ?? 100),
    estimated: m.choice?.estimated ?? false,
  }));
}

/** Type what you ate → AI splits it into items → matched in code → you review → only then saved. */
export function TypeFoodTab({ date, meal, onLogged }: { date: string; meal: Meal; onLogged: () => void }) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [status, setStatus] = useState<"idle" | "reading" | "saving">("idle");
  const [error, setError] = useState<string | null>(null);

  const read = async () => {
    setStatus("reading");
    setError(null);
    try {
      const res = await fetch("/api/ai/parse-food", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const body = await res.json();
      if (!res.ok) setError(body.error ?? "Couldn't read that.");
      else if (!body.items.length) setError("No foods found in that text. Try listing what you ate, e.g. \"2 eggs, 1 roti, dal\".");
      else setRows(toRows(body.items));
    } catch {
      setError("Couldn't reach the server. Check your connection.");
    } finally {
      setStatus("idle");
    }
  };

  const update = (id: number, patch: Partial<Row>) => setRows((r) => r!.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const ready = (rows ?? []).filter((r) => r.food && Number(r.qty) > 0);

  const save = async () => {
    setStatus("saving");
    setError(null);
    for (const r of ready) {
      const unit = unitOptions(r.food!).find((o) => o.key === r.unitKey)!;
      const res = await logFood({
        date,
        meal,
        source: r.food!.source,
        sourceId: r.food!.sourceId,
        name: r.food!.name,
        brand: r.food!.brand,
        note: r.food!.note,
        unit: { label: unit.label, gramsPerUnit: unit.gramsPerUnit, perUnit: unit.perUnit },
        quantity: Number(r.qty),
      });
      if (!res.ok) {
        setStatus("idle");
        setError(`Couldn't save ${r.food!.name}: ${res.error}`);
        setRows((all) => all!.filter((x) => x.id >= r.id)); // keep the ones not yet saved
        return;
      }
    }
    onLogged();
  };

  if (!rows) {
    return (
      <div className="grid gap-3">
        <label className="grid gap-1.5 text-sm font-medium">
          What did you eat?
          <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={500} rows={3} placeholder="e.g. 2 eggs, 1 roti, a bowl of dal, chai with sugar" className="font-normal" />
        </label>
        {error && (
          <p role="alert" className={errorText}>
            {error}
          </p>
        )}
        <Button size="lg" onClick={read} disabled={status === "reading" || text.trim().length < 2}>
          <Sparkles aria-hidden /> {status === "reading" ? "Reading…" : "Read it"}
        </Button>
        <p className={caption}>
          What you type is sent to Anthropic&apos;s API to split it into foods. Nutrition comes from USDA, Open Food Facts and My foods, and nothing is saved until you confirm.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">Check each item, then log them all.</p>
      <ul className="grid gap-2">
        {rows.map((r) => {
          const options = r.food ? unitOptions(r.food) : [];
          const unit = options.find((o) => o.key === r.unitKey) ?? options[0];
          const kcal = unit && Number(r.qty) > 0 ? Math.round(totalsFor(unit.perUnit, Number(r.qty)).kcal) : null;
          return (
            <li key={r.id} className={cn(cardSurface, "grid gap-2 p-3")}>
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm text-muted-foreground">“{r.label}”</p>
                <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`Remove ${r.label}`} onClick={() => setRows(rows.filter((x) => x.id !== r.id))}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
              {r.food ? (
                <>
                  <NativeSelect
                    aria-label={`Food for ${r.label}`}
                    value={`${r.food.source}:${r.food.sourceId}`}
                    onChange={(e) => {
                      const all = [r.food!, ...r.alternatives];
                      const next = all.find((f) => `${f.source}:${f.sourceId}` === e.target.value)!;
                      const opts = unitOptions(next);
                      const first = opts.find((o) => o.key !== "g") ?? opts[0];
                      update(r.id, { food: next, alternatives: all.filter((f) => f !== next), unitKey: first.key, qty: first.key === "g" ? "100" : "1", estimated: false });
                    }}
                    className="h-11"
                  >
                    {[r.food, ...r.alternatives].map((f) => (
                      <option key={`${f.source}:${f.sourceId}`} value={`${f.source}:${f.sourceId}`}>
                        {f.name}
                        {f.brand ? ` (${f.brand})` : ""}
                      </option>
                    ))}
                  </NativeSelect>
                  <div className="flex items-center gap-2">
                    <Input
                      aria-label={`Amount for ${r.label}`}
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={r.qty}
                      onChange={(e) => update(r.id, { qty: e.target.value, estimated: false })}
                      className="h-11 w-20 shrink-0 px-2 text-center tabular-nums"
                    />
                    <NativeSelect
                      aria-label={`Unit for ${r.label}`}
                      value={unit?.key}
                      onChange={(e) => update(r.id, { unitKey: e.target.value, qty: e.target.value === "g" ? "100" : "1", estimated: false })}
                      className="h-11"
                      wrapperClassName="flex-1"
                    >
                      {options.map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </NativeSelect>
                    <span className="w-16 shrink-0 text-right text-sm font-semibold tabular-nums">{kcal === null ? "–" : `${kcal} kcal`}</span>
                  </div>
                  <p className={cn(caption, "flex flex-wrap items-center gap-1.5")}>
                    <SourceBadge source={r.food.source} />
                    {r.estimated && <span>Weight estimated: check it</span>}
                  </p>
                </>
              ) : (
                <p className="text-[13px] leading-[18px] font-medium text-warning-text">No match found. Remove it and add it from Search or My foods.</p>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      <Button size="lg" onClick={save} disabled={status === "saving" || ready.length === 0}>
        {status === "saving" ? "Saving…" : `Log ${ready.length} item${ready.length === 1 ? "" : "s"} to ${MEAL_LABELS[meal]}`}
      </Button>
      <Button variant="ghost" onClick={() => setRows(null)} disabled={status === "saving"}>
        Start over
      </Button>
    </div>
  );
}
