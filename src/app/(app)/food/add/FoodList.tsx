"use client";

import { ChevronRight } from "lucide-react";
import { SourceBadge } from "@/components/food/SourceBadge";
import { caption, rowSurface } from "@/components/food/surfaces";
import { ListGroup } from "@/components/ui/list";
import type { FoodItem } from "@/lib/food/types";
import { cn } from "@/lib/utils";

/** "145 kcal / 100 g" or, without weights, "120 kcal / 1 piece". */
function summary(item: FoodItem): string {
  if (item.per100g) return `${Math.round(item.per100g.kcal)} kcal / 100 g`;
  const s = item.servings.find((x) => x.nutrition);
  return s?.nutrition ? `${Math.round(s.nutrition.kcal)} kcal / ${s.label}` : "";
}

export function FoodList({ items, onSelect, busyId }: { items: FoodItem[]; onSelect: (item: FoodItem) => void; busyId?: string | null }) {
  return (
    <ListGroup>
      {items.map((item) => (
        <li key={`${item.source}:${item.sourceId}`}>
          <button type="button" onClick={() => onSelect(item)} disabled={busyId === item.sourceId} className={cn(rowSurface, "disabled:opacity-60")}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] leading-5 font-medium">{item.name}</p>
              <p className={cn(caption, "mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5")}>
                <SourceBadge source={item.source} />
                {item.brand && <span className="truncate">{item.brand}</span>}
                {item.note && <span>· {item.note}</span>}
                <span className="tabular-nums">· {summary(item)}</span>
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
          </button>
        </li>
      ))}
    </ListGroup>
  );
}
