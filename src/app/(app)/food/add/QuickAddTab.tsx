"use client";

import { useState, useTransition } from "react";
import { errorText } from "@/components/food/surfaces";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MEAL_LABELS, type Meal } from "@/lib/food/nutrition";
import { quickAdd } from "../actions";

const opt = (s: string) => (s.trim() === "" ? undefined : Number(s));

export function QuickAddTab({ date, meal, onLogged }: { date: string; meal: Meal; onLogged: () => void }) {
  const [f, setF] = useState({ name: "", kcal: "", protein: "", carbs: "", fat: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await quickAdd({ date, meal, name: f.name, kcal: opt(f.kcal), protein: opt(f.protein), carbs: opt(f.carbs), fat: opt(f.fat) });
      if (r.ok) onLogged();
      else setErrors({ ...(r.fieldErrors ?? {}), form: r.error });
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-1.5">
        <Label htmlFor="qa-name">
          Name <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input id="qa-name" placeholder="e.g. Office lunch" value={f.name} onChange={set("name")} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="qa-kcal">Calories</Label>
        <Input id="qa-kcal" type="number" inputMode="numeric" min="1" value={f.kcal} onChange={set("kcal")} aria-invalid={Boolean(errors.kcal)} />
        {errors.kcal && <p className={errorText}>{errors.kcal}</p>}
      </div>
      <fieldset className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-3">
        <legend className="mb-1.5 text-sm font-medium">
          Macros <span className="font-normal text-muted-foreground">(optional, grams)</span>
        </legend>
        {(["protein", "carbs", "fat"] as const).map((k) => (
          <div key={k} className="grid gap-1">
            <Label htmlFor={`qa-${k}`} className="text-[13px] leading-[18px] font-normal text-muted-foreground capitalize">
              {k}
            </Label>
            <Input id={`qa-${k}`} type="number" inputMode="decimal" min="0" step="any" value={f[k]} onChange={set(k)} />
          </div>
        ))}
      </fieldset>
      {errors.form && (
        <p role="alert" className={errorText}>
          {errors.form}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Adding…" : `Add to ${MEAL_LABELS[meal]}`}
      </Button>
    </form>
  );
}
