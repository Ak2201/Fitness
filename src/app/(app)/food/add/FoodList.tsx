"use client";

import { ChevronRight } from "lucide-react";
import { SourceBadge } from "@/components/food/SourceBadge";
import type { FoodItem } from "@/lib/food/types";

/** "145 kcal / 100 g" or, without weights, "120 kcal / 1 piece". */
function summary(item: FoodItem): string {
  if (item.per100g) return `${Math.round(item.per100g.kcal)} kcal / 100 g`;
  const s = item.servings.find((x) => x.nutrition);
  return s?.nutrition ? `${Math.round(s.nutrition.kcal)} kcal / ${s.label}` : "";
}

export function FoodList({ items, onSelect, busyId }: { items: FoodItem[]; onSelect: (item: FoodItem) => void; busyId?: string | null }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {items.map((item) => (
        <li key={`${item.source}:${item.sourceId}`}>
          <button
            type="button"
            onClick={() => onSelect(item)}
            disabled={busyId === item.sourceId}
            className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 disabled:opacity-60"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{item.name}</p>
              <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                <SourceBadge source={item.source} />
                {item.brand && <span className="truncate">{item.brand}</span>}
                {item.note && <span>· {item.note}</span>}
                <span className="tabular-nums">· {summary(item)}</span>
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
