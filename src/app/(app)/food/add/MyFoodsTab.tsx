"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cardSurface, caption, errorText } from "@/components/food/surfaces";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListGroup } from "@/components/ui/list";
import { customFoodToItem, type CustomFoodRow } from "@/lib/food/custom";
import type { FoodItem } from "@/lib/food/types";
import { cn } from "@/lib/utils";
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
            <summary className="flex min-h-11 w-fit cursor-pointer items-center rounded-lg font-medium text-muted-foreground hover:text-foreground">Manage My foods</summary>
            <ListGroup className="mt-1">
              {foods.map((food) => (
                <li key={food.id} className="flex min-h-14 items-center justify-between gap-2 py-1.5 pr-2 pl-4">
                  <span className="min-w-0 truncate text-[15px] leading-5 font-medium">{food.name}</span>
                  <Button variant="ghost" size="icon" className="text-muted-foreground" onClick={() => remove(food.id)} disabled={pending} aria-label={`Delete ${food.name}`}>
                    <Trash2 aria-hidden />
                  </Button>
                </li>
              ))}
            </ListGroup>
            <p className={cn(caption, "mt-2")}>Deleting a food doesn&apos;t change days you already logged it.</p>
          </details>
        </>
      )}

      {adding ? (
        <form onSubmit={save} className={cn(cardSurface, "grid gap-4 p-4")} noValidate>
          <h3 className="text-base font-semibold">New food</h3>
          <div className="grid gap-1.5">
            <Label htmlFor="cf-name">Name</Label>
            <Input id="cf-name" placeholder="e.g. Roti (home)" value={f.name} onChange={set("name")} aria-invalid={Boolean(errors.name)} />
            {errors.name && <p className={errorText}>{errors.name}</p>}
          </div>
          <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="cf-serving">One serving is</Label>
              <Input id="cf-serving" placeholder="1 piece" value={f.servingLabel} onChange={set("servingLabel")} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cf-grams">
                Grams <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input id="cf-grams" type="number" inputMode="decimal" min="0" step="any" value={f.grams} onChange={set("grams")} aria-invalid={Boolean(errors.gramsPerServing)} />
            </div>
          </div>
          {errors.gramsPerServing && <p className={errorText}>{errors.gramsPerServing}</p>}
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
                <Label htmlFor={`cf-${k}`} className="text-[13px] leading-[18px] font-normal text-muted-foreground">
                  {label}
                </Label>
                <Input id={`cf-${k}`} type="number" inputMode="decimal" min="0" step="any" value={f[k]} onChange={set(k)} aria-invalid={Boolean(errors[k])} className="px-2 text-center tabular-nums" />
              </div>
            ))}
          </fieldset>
          {errors.kcal && <p className={errorText}>{errors.kcal}</p>}
          {errors.form && (
            <p role="alert" className={errorText}>
              {errors.form}
            </p>
          )}
          <div className="flex gap-3">
            {foods.length > 0 && (
              <Button type="button" variant="outline" size="lg" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            )}
            <Button type="submit" size="lg" className="min-w-0 flex-1" disabled={pending}>
              {pending ? "Saving…" : "Save to My foods"}
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="tonal" onClick={() => setAdding(true)}>
          <Plus aria-hidden /> New food
        </Button>
      )}
    </div>
  );
}
