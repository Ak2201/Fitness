"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CustomFoodRow } from "@/lib/food/custom";
import { MEAL_LABELS, MEALS, type Meal } from "@/lib/food/nutrition";
import type { RecipeView, SavedMealView } from "@/lib/food/queries";
import type { RecentFood } from "@/lib/food/recent";
import type { FoodItem } from "@/lib/food/types";
import { cn } from "@/lib/utils";
import { AmountPicker } from "./AmountPicker";
import { BarcodeTab } from "./BarcodeTab";
import { FoodList } from "./FoodList";
import { MyFoodsTab } from "./MyFoodsTab";
import { QuickAddTab } from "./QuickAddTab";
import { RecipesSection } from "./RecipesSection";
import { SavedMealsTab } from "./SavedMealsTab";
import { SearchTab } from "./SearchTab";
import { TypeFoodTab } from "./TypeFoodTab";

const TABS = [
  { key: "search", label: "Search" },
  { key: "type", label: "Type it" },
  { key: "recent", label: "Recent" },
  { key: "meals", label: "Meals" },
  { key: "mine", label: "My foods" },
  { key: "quick", label: "Quick add" },
  { key: "barcode", label: "Barcode" },
] as const;
type Tab = (typeof TABS)[number]["key"];

interface Props {
  date: string;
  initialMeal: Meal;
  recent: RecentFood[];
  customFoods: CustomFoodRow[];
  savedMeals?: SavedMealView[];
  recipes?: RecipeView[];
}

export function AddFood({ date, initialMeal, recent, customFoods, savedMeals = [], recipes = [] }: Props) {
  const router = useRouter();
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const [tab, setTab] = useState<Tab>(recent.length ? "recent" : "search");
  const [selected, setSelected] = useState<{ item: FoodItem; initial?: { unitLabel: string; quantity: number } } | null>(null);

  const done = () => {
    router.push(`/food?date=${date}`);
    router.refresh();
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Meal">
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={meal === m}
            onClick={() => setMeal(m)}
            className={cn(
              "h-9 rounded-full border px-3.5 text-sm font-medium transition-colors",
              meal === m ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
            )}
          >
            {MEAL_LABELS[m]}
          </button>
        ))}
      </div>

      {selected ? (
        <AmountPicker
          key={`${selected.item.source}:${selected.item.sourceId}`}
          item={selected.item}
          initial={selected.initial}
          date={date}
          meal={meal}
          onBack={() => setSelected(null)}
          onLogged={done}
        />
      ) : (
        <>
          <div className="-mx-4 flex gap-1 overflow-x-auto border-b px-4" role="tablist" aria-label="Ways to add food">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                  tab === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel">
            {tab === "search" && <SearchTab onSelect={(item) => setSelected({ item })} />}
            {tab === "type" && <TypeFoodTab date={date} meal={meal} onLogged={done} />}
            {tab === "recent" &&
              (recent.length ? (
                <FoodList
                  items={recent.map((r) => r.item)}
                  onSelect={(item) => {
                    const r = recent.find((x) => x.item === item)!;
                    setSelected({ item, initial: { unitLabel: r.lastUnit, quantity: r.lastQuantity } });
                  }}
                />
              ) : (
                <p className="text-sm text-muted-foreground">Foods you log will show up here for one-tap logging.</p>
              ))}
            {tab === "meals" && (
              <div className="grid gap-5">
                <SavedMealsTab meals={savedMeals} date={date} meal={meal} onLogged={done} />
                <RecipesSection recipes={recipes} date={date} meal={meal} onLogged={done} />
              </div>
            )}
            {tab === "mine" && <MyFoodsTab foods={customFoods} onSelect={(item) => setSelected({ item })} />}
            {tab === "quick" && <QuickAddTab date={date} meal={meal} onLogged={done} />}
            {tab === "barcode" && <BarcodeTab onSelect={(item) => setSelected({ item })} />}
          </div>
        </>
      )}
    </div>
  );
}
