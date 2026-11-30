"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { customFoodToItem, type CustomFoodRow } from "@/lib/food/custom";
import type { FoodItem } from "@/lib/food/types";
import { createCustomFood, deleteCustomFood } from "../actions";
import { FoodList } from "./FoodList";

const EMPTY = { name: "", servingLabel: "1 serving", grams: "", kcal: "", protein: "", carbs: "", fat: "" };
const num = (s: string) => (s.trim() === "" ? 0 : Number(s));

export function MyFoodsTab({ foods, onSelect }: { foods: CustomFoodRow[]; onSelect: (item: FoodItem) => void }) {
  const router = useRouter();
  const [adding, setAdding] = useState(foods.length === 0);
  const [f, setF] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await createCustomFood({
        name: f.name,
        servingLabel: f.servingLabel,
        gramsPerServing: f.grams.trim() === "" ? null : Number(f.grams),
        kcal: f.kcal.trim() === "" ? undefined : Number(f.kcal),
        protein: num(f.protein),
        carbs: num(f.carbs),
        fat: num(f.fat),
      });
      if (r.ok) {
        setF(EMPTY);
        setErrors({});
        setAdding(false);
        router.refresh();
      } else setErrors({ ...(r.fieldErrors ?? {}), form: r.error });
    });
  };

  const remove = (id: string) =>
    start(async () => {
      const r = await deleteCustomFood({ id });
      if (r.ok) router.refresh();
    });

  return (
    <div className="grid gap-4">
      {foods.length > 0 && (
        <>
          <FoodList items={foods.map(customFoodToItem)} onSelect={onSelect} />
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Manage My foods</summary>
            <ul className="mt-2 divide-y rounded-xl border bg-card">
              {foods.map((food) => (
                <li key={food.id} className="flex items-center justify-between gap-2 px-4 py-2">
                  <span>{food.name}</span>
                  <Button variant="ghost" size="sm" onClick={() => remove(food.id)} disabled={pending} aria-label={`Delete ${food.name}`}>
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-muted-foreground">Deleting a food doesn&apos;t change days you already logged it.</p>
          </details>
        </>
      )}

      {adding ? (
        <form onSubmit={save} className="grid gap-4 rounded-xl border bg-card p-4" noValidate>
          <h3 className="font-semibold">New food</h3>
          <div className="grid gap-1.5">
            <Label htmlFor="cf-name">Name</Label>
            <Input id="cf-name" placeholder="e.g. Roti (home)" value={f.name} onChange={set("name")} aria-invalid={Boolean(errors.name)} className="h-11 text-base" />
            {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
          </div>
          <div className="grid grid-cols-[1.5fr_1fr] gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="cf-serving">One serving is</Label>
              <Input id="cf-serving" placeholder="1 piece" value={f.servingLabel} onChange={set("servingLabel")} className="h-11 text-base" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cf-grams">
                Grams <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input id="cf-grams" type="number" inputMode="decimal" min="0" step="any" value={f.grams} onChange={set("grams")} aria-invalid={Boolean(errors.gramsPerServing)} className="h-11 text-base" />
            </div>
          </div>
          {errors.gramsPerServing && <p className="text-sm text-destructive">{errors.gramsPerServing}</p>}
          <fieldset className="grid grid-cols-4 gap-2">
            <legend className="mb-1.5 text-sm font-medium">Per serving</legend>
            {(
              [
                ["kcal", "kcal"],
                ["protein", "Protein g"],
                ["carbs", "Carbs g"],
                ["fat", "Fat g"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="grid gap-1">
                <Label htmlFor={`cf-${k}`} className="text-xs text-muted-foreground">{label}</Label>
                <Input id={`cf-${k}`} type="number" inputMode="decimal" min="0" step="any" value={f[k]} onChange={set(k)} aria-invalid={Boolean(errors[k])} className="h-11 px-2 text-base" />
              </div>
            ))}
          </fieldset>
          {errors.kcal && <p className="text-sm text-destructive">{errors.kcal}</p>}
          {errors.form && (
            <p role="alert" className="text-sm text-destructive">
              {errors.form}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" className="h-11 flex-1" disabled={pending}>
              {pending ? "Saving…" : "Save to My foods"}
            </Button>
            {foods.length > 0 && (
              <Button type="button" variant="outline" className="h-11" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      ) : (
        <Button variant="outline" className="h-11" onClick={() => setAdding(true)}>
          <Plus aria-hidden /> New food
        </Button>
      )}
    </div>
  );
}
