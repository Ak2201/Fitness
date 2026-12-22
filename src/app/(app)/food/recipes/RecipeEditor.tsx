"use client";

import { History, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { caption, errorText } from "@/components/food/surfaces";
import { StickyActionBar } from "@/components/layout/StickyActionBar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListGroup } from "@/components/ui/list";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
import { StatGrid, StatTile } from "@/components/ui/stat";
import { Textarea } from "@/components/ui/textarea";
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
            <Button type="button" variant="ghost" onClick={() => setPicking(false)} className="-ml-2 w-fit px-2 text-sm font-medium text-muted-foreground">
              ← Back to recipe
            </Button>
            <div className={segmentedList} role="tablist" aria-label="Find an ingredient">
              {PICK_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  onClick={() => setTab(t.key)}
                  className={segmentedItem(tab === t.key)}
                >
                  <span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
            <div role="tabpanel">
              {tab === "search" && <SearchTab onSelect={setSelected} />}
              {tab === "recent" && (recent.length ? <FoodList items={recent.map((r) => r.item)} onSelect={setSelected} /> : (
                  <EmptyState compact icon={History}>
                    Foods you log show up here.
                  </EmptyState>
                ))}
              {tab === "mine" && <MyFoodsTab foods={customFoods} onSelect={setSelected} />}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="recipe-name">Name</Label>
          <Input id="recipe-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Chicken curry" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="recipe-servings">Servings</Label>
          <Input id="recipe-servings" type="number" inputMode="decimal" min="0.5" step="0.5" value={servings} onChange={(e) => setServings(e.target.value)} className="tabular-nums" />
        </div>
      </div>

      <section className="grid gap-3" aria-labelledby="ingredients-h">
        <h2 id="ingredients-h" className="text-base font-semibold">
          Ingredients
        </h2>
        {items.length === 0 && <p className="text-sm text-muted-foreground">Add everything that goes in, with the amounts for the whole recipe.</p>}
        {items.length > 0 && (
          <ListGroup>
            {items.map((i, idx) => (
              <li key={`${i.sourceId}-${idx}`} className="flex min-h-14 items-center gap-3 py-1.5 pr-2 pl-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] leading-5 font-medium">{i.name}</p>
                  <p className={cn(caption, "tabular-nums")}>
                    {amount(i)} · {Math.round(totalsFor(i.perUnit, i.quantity).kcal)} kcal
                  </p>
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => setItems((l) => l.filter((_, j) => j !== idx))} className="text-muted-foreground" aria-label={`Remove ${i.name}`}>
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ListGroup>
        )}
        <Button variant="tonal" onClick={() => setPicking(true)}>
          <Plus aria-hidden /> Add ingredient
        </Button>
      </section>

      {nutrition && (
        <div className="grid gap-2" aria-live="polite">
          <p className={caption}>Per serving (of {formatQuantity(n)})</p>
          <StatGrid cols={4}>
            <StatTile surface="card" label="kcal" value={Math.round(nutrition.perServing.kcal)} />
            <StatTile surface="card" label="Protein g" value={nutrition.perServing.protein} />
            <StatTile surface="card" label="Carbs g" value={nutrition.perServing.carbs} />
            <StatTile surface="card" label="Fat g" value={nutrition.perServing.fat} />
          </StatGrid>
          {nutrition.gramsPerServing !== null && <p className={caption}>About {Math.round(nutrition.gramsPerServing)} g per serving.</p>}
        </div>
      )}

      <label className="grid gap-1.5 text-sm font-medium">
        Notes <span className="font-normal text-muted-foreground">(optional)</span>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={3} className="font-normal" />
      </label>

      <p className={caption}>Food you already logged from this recipe keeps its numbers if you change it later.</p>

      {recipe &&
        (confirmDelete ? (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
            <Button
              variant="destructive-solid"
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
          <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
            Delete recipe…
          </Button>
        ))}

      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
      <StickyActionBar>
        <Button size="lg" onClick={save} disabled={pending || !name.trim() || items.length === 0 || !(n > 0)}>
          {pending ? "Saving…" : "Save recipe"}
        </Button>
      </StickyActionBar>
    </div>
  );
}
