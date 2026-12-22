"use client";

import { ChevronLeft, History, MessageSquareText, Repeat, ScanBarcode, Zap, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { chipClasses, chipRowScroll } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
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
  const empty = (icon: LucideIcon, text: string) => (
    <EmptyState compact icon={icon}>
      {text}
    </EmptyState>
  );

  return (
    <div className="grid gap-4">
      <div className={chipRowScroll} role="radiogroup" aria-label="Meal">
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={meal === m}
            onClick={() => setMeal(m)}
            className={chipClasses({ selected: meal === m })}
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
          <Button type="button" variant="ghost" onClick={() => setTab("recent")} className="-ml-2 w-fit gap-1 px-2 text-sm font-medium text-muted-foreground">
            <ChevronLeft className="size-4" aria-hidden /> Back to search
          </Button>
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
                  <Button key={key} type="button" variant="secondary" onClick={() => setTab(key)} className="h-16 min-w-0 flex-col gap-1 rounded-xl px-2 text-sm font-medium">
                    <Icon className="size-5 text-muted-foreground" aria-hidden />
                    {label}
                  </Button>
                ))}
              </div>

              <div className={segmentedList} role="tablist" aria-label="Your foods">
                {TABS.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.key}
                    onClick={() => setTab(t.key)}
                    className={cn(segmentedItem(tab === t.key), "px-1")}
                  >
                    <span className="truncate">{t.label}</span>
                  </button>
                ))}
              </div>

              <div role="tabpanel">
                {tab === "recent" && (recent.length ? <FoodList items={recent.map((r) => r.item)} onSelect={pickRecent(recent)} /> : empty(History, "Foods you log show up here for one-tap logging."))}
                {tab === "frequent" &&
                  (frequent.length ? <FoodList items={frequent.map((r) => r.item)} onSelect={pickRecent(frequent)} /> : empty(Repeat, "Foods you log often show up here."))}
                {tab === "meals" && (
                  <div className="grid gap-6">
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
