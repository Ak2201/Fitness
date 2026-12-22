"use client";

import { ArrowLeft, MessageSquareText, ScanBarcode, Zap } from "lucide-react";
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
  { key: "recent", label: "Recent" },
  { key: "frequent", label: "Frequent" },
  { key: "mine", label: "My foods" },
  { key: "meals", label: "Meals" },
] as const;
type Tab = (typeof TABS)[number]["key"] | "type" | "quick" | "barcode";

const WAYS = [
  { key: "type", label: "Type it", icon: MessageSquareText },
  { key: "quick", label: "Quick add", icon: Zap },
  { key: "barcode", label: "Barcode", icon: ScanBarcode },
] as const;

interface Props {
  date: string;
  initialMeal: Meal;
  recent: RecentFood[];
  frequent?: RecentFood[];
  customFoods: CustomFoodRow[];
  savedMeals?: SavedMealView[];
  recipes?: RecipeView[];
  /** Start with this food chosen (from a "Close the gap" idea). */
  initialPick?: { item: FoodItem; initial?: { unitLabel: string; quantity: number } } | null;
}

export function AddFood({ date, initialMeal, recent, frequent = [], customFoods, savedMeals = [], recipes = [], initialPick = null }: Props) {
  const router = useRouter();
  const [meal, setMeal] = useState<Meal>(initialMeal);
  const [tab, setTab] = useState<Tab>("recent");
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<{ item: FoodItem; initial?: { unitLabel: string; quantity: number } } | null>(initialPick);

  const done = () => {
    router.push(`/food?date=${date}`);
    router.refresh();
  };

  const pickRecent = (list: RecentFood[]) => (item: FoodItem) => {
    const r = list.find((x) => x.item === item)!;
    setSelected({ item, initial: { unitLabel: r.lastUnit, quantity: r.lastQuantity } });
  };
  const empty = (text: string) => <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">{text}</p>;

  return (
    <div className="grid gap-4">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="Meal">
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={meal === m}
            onClick={() => setMeal(m)}
            className={cn(
              "h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition-colors",
              meal === m ? "border-brand bg-brand text-brand-foreground" : "bg-card hover:bg-muted",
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
      ) : tab === "type" || tab === "quick" || tab === "barcode" ? (
        <div className="grid gap-4">
          <button type="button" onClick={() => setTab("recent")} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden /> Back to search
          </button>
          {tab === "type" && <TypeFoodTab date={date} meal={meal} onLogged={done} />}
          {tab === "quick" && <QuickAddTab date={date} meal={meal} onLogged={done} />}
          {tab === "barcode" && <BarcodeTab onSelect={(item) => setSelected({ item })} />}
        </div>
      ) : (
        <>
          <SearchTab onSelect={(item) => setSelected({ item })} onActive={setSearching} autoFocus={false} />

          {!searching && (
            <>
              <div className="grid grid-cols-3 gap-2">
                {WAYS.map(({ key, label, icon: Icon }) => (
                  <button key={key} type="button" onClick={() => setTab(key)} className="flex flex-col items-center gap-1.5 rounded-2xl border bg-card py-3 text-sm font-medium transition-colors hover:bg-muted">
                    <span className="grid size-10 place-items-center rounded-full bg-brand/10 text-brand-text" aria-hidden>
                      <Icon className="size-5" />
                    </span>
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex gap-1 rounded-2xl bg-muted p-1" role="tablist" aria-label="Your foods">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.key}
                    onClick={() => setTab(t.key)}
                    className={cn("h-9 flex-1 rounded-xl text-sm font-medium transition-colors", tab === t.key ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div role="tabpanel">
                {tab === "recent" && (recent.length ? <FoodList items={recent.map((r) => r.item)} onSelect={pickRecent(recent)} /> : empty("Foods you log show up here for one-tap logging."))}
                {tab === "frequent" &&
                  (frequent.length ? <FoodList items={frequent.map((r) => r.item)} onSelect={pickRecent(frequent)} /> : empty("Foods you log often show up here."))}
                {tab === "meals" && (
                  <div className="grid gap-5">
                    <SavedMealsTab meals={savedMeals} date={date} meal={meal} onLogged={done} />
                    <RecipesSection recipes={recipes} date={date} meal={meal} onLogged={done} />
                  </div>
                )}
                {tab === "mine" && <MyFoodsTab foods={customFoods} onSelect={(item) => setSelected({ item })} />}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
