"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { CustomFoodRow } from "@/lib/food/custom";
import type { MealItem } from "@/lib/food/meals";
import { formatQuantity, totalsFor } from "@/lib/food/nutrition";
import { recipeNutrition } from "@/lib/food/recipes";
import type { RecentFood } from "@/lib/food/recent";
import type { FoodItem } from "@/lib/food/types";
import { cn } from "@/lib/utils";
import { AmountPicker } from "../add/AmountPicker";
import { FoodList } from "../add/FoodList";
import { MyFoodsTab } from "../add/MyFoodsTab";
import { SearchTab } from "../add/SearchTab";
import { deleteRecipe, saveRecipe } from "./actions";

type Ingredient = MealItem & { source: "usda" | "off" | "custom" | "builtin" };
const PICK_TABS = [
  { key: "search", label: "Search" },
  { key: "recent", label: "Recent" },
  { key: "mine", label: "My foods" },
] as const;

const amount = (i: MealItem) => (i.unit === "g" ? `${formatQuantity(i.quantity)} g` : `${formatQuantity(i.quantity)} × ${i.unit}`);

export function RecipeEditor({
  recipe,
  recent,
  customFoods,
}: {
  recipe?: { id: string; name: string; servings: number; notes: string | null; ingredients: MealItem[] };
  recent: RecentFood[];
  customFoods: CustomFoodRow[];
}) {
  const router = useRouter();
  const [name, setName] = useState(recipe?.name ?? "");
  const [servings, setServings] = useState(String(recipe?.servings ?? 4));
  const [notes, setNotes] = useState(recipe?.notes ?? "");
  const [items, setItems] = useState<Ingredient[]>((recipe?.ingredients ?? []).filter((i): i is Ingredient => i.source !== "quick_add" && i.source !== "recipe"));
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState<(typeof PICK_TABS)[number]["key"]>("search");
  const [selected, setSelected] = useState<FoodItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const n = Number(servings);
  const nutrition = useMemo(() => (items.length && n > 0 ? recipeNutrition(items, n) : null), [items, n]);

  const save = () =>
    start(async () => {
      setError(null);
      const r = await saveRecipe({
        id: recipe?.id,
        name,
        servings: n,
        notes,
        ingredients: items.map((i) => ({
          source: i.source,
          sourceId: i.sourceId,
          name: i.name,
          brand: i.brand,
          note: i.note,
          unit: { label: i.unit, gramsPerUnit: i.gramsPerUnit, perUnit: i.perUnit },
          quantity: i.quantity,
        })),
      });
      if (!r.ok) return setError(r.error);
      router.push("/food/recipes");
      router.refresh();
    });

  if (picking) {
    return (
      <div className="grid gap-4">
        {selected ? (
          <AmountPicker
            key={`${selected.source}:${selected.sourceId}`}
            item={selected}
            date=""
            meal="lunch"
            onBack={() => setSelected(null)}
            onLogged={() => {}}
            onPick={({ unit, quantity }) => {
              setItems((list) => [
                ...list,
                { name: selected.name, brand: selected.brand, note: selected.note, source: selected.source, sourceId: selected.sourceId, quantity, unit: unit.label, gramsPerUnit: unit.gramsPerUnit, perUnit: unit.perUnit },
              ]);
              setSelected(null);
              setPicking(false);
            }}
          />
        ) : (
          <>
            <button type="button" onClick={() => setPicking(false)} className="w-fit text-sm text-muted-foreground hover:text-foreground">
              ← Back to recipe
            </button>
            <div className="-mx-4 flex gap-1 overflow-x-auto border-b px-4" role="tablist" aria-label="Find an ingredient">
              {PICK_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => setTab(t.key)}
                  className={cn("-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium", tab === t.key ? "border-primary" : "border-transparent text-muted-foreground")}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div role="tabpanel">
              {tab === "search" && <SearchTab onSelect={setSelected} />}
              {tab === "recent" && (recent.length ? <FoodList items={recent.map((r) => r.item)} onSelect={setSelected} /> : <p className="text-sm text-muted-foreground">Foods you log show up here.</p>)}
              {tab === "mine" && <MyFoodsTab foods={customFoods} onSelect={setSelected} />}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="recipe-name">Name</Label>
          <Input id="recipe-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Chicken curry" className="h-11 text-base" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="recipe-servings">Servings</Label>
          <Input id="recipe-servings" type="number" inputMode="decimal" min="0.5" step="0.5" value={servings} onChange={(e) => setServings(e.target.value)} className="h-11 text-base" />
        </div>
      </div>

      <section className="grid gap-2" aria-labelledby="ingredients-h">
        <h2 id="ingredients-h" className="font-semibold">
          Ingredients
        </h2>
        {items.length === 0 && <p className="text-sm text-muted-foreground">Add everything that goes in, with the amounts for the whole recipe.</p>}
        <ul className="divide-y rounded-xl border bg-card">
          {items.map((i, idx) => (
            <li key={`${i.sourceId}-${idx}`} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{i.name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {amount(i)} · {Math.round(totalsFor(i.perUnit, i.quantity).kcal)} kcal
                </p>
              </div>
              <button type="button" onClick={() => setItems((l) => l.filter((_, j) => j !== idx))} className="grid size-9 place-items-center text-muted-foreground" aria-label={`Remove ${i.name}`}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <Button variant="outline" className="h-11" onClick={() => setPicking(true)}>
          <Plus aria-hidden /> Add ingredient
        </Button>
      </section>

      {nutrition && (
        <div className="grid gap-1 rounded-xl bg-muted/60 p-3" aria-live="polite">
          <p className="text-xs text-muted-foreground">Per serving (of {formatQuantity(n)})</p>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ["kcal", Math.round(nutrition.perServing.kcal)],
              ["Protein g", nutrition.perServing.protein],
              ["Carbs g", nutrition.perServing.carbs],
              ["Fat g", nutrition.perServing.fat],
            ].map(([label, v]) => (
              <div key={label}>
                <p className="text-lg font-semibold tabular-nums">{v}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>
          {nutrition.gramsPerServing !== null && <p className="text-xs text-muted-foreground">About {Math.round(nutrition.gramsPerServing)} g per serving.</p>}
        </div>
      )}

      <label className="grid gap-1.5 text-sm font-medium">
        Notes <span className="font-normal text-muted-foreground">(optional)</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={3} className="rounded-lg border border-input bg-background px-3 py-2 text-base font-normal" />
      </label>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button className="h-12" onClick={save} disabled={pending || !name.trim() || items.length === 0 || !(n > 0)}>
        {pending ? "Saving…" : "Save recipe"}
      </Button>
      {recipe &&
        (confirmDelete ? (
          <div className="flex gap-2">
            <Button variant="outline" className="h-11 flex-1" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
            <Button
              variant="destructive"
              className="h-11 flex-1"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteRecipe({ id: recipe.id });
                  if (!r.ok) return setError(r.error);
                  router.push("/food/recipes");
                  router.refresh();
                })
              }
            >
              Delete recipe
            </Button>
          </div>
        ) : (
          <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
            Delete recipe…
          </Button>
        ))}
      <p className="text-xs text-muted-foreground">Food you already logged from this recipe keeps its numbers if you change it later.</p>
    </div>
  );
}
