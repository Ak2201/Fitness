"use client";

import { useId, useState } from "react";
import { RebuildPlanButton } from "@/components/training/RebuildPlanButton";
import { Button } from "@/components/ui/button";
import { chipClasses, chipRowWrap } from "@/components/ui/chip";
import { defaultsForPlace, EQUIPMENT_ITEMS, ITEM_LABELS, normaliseItems, PLACE_LABELS, PLACES, type EquipmentSetting } from "@/lib/training/equipment";
import { cn } from "@/lib/utils";
import { caption } from "../styles";

const PLACE_HINTS: Record<EquipmentSetting["place"], string> = {
  big_gym: "Everything ticked.",
  small_gym: "Free weights, cables, a few machines.",
  home_gym: "Free weights, a bench and a bar.",
  bodyweight: "No equipment.",
};

/**
 * "Where you train" (Phase 19): a place ticks sensible defaults, then any item can be ticked or unticked.
 * Saved with the rest of the form; the plan builder, quick workouts and the replace picker use it.
 */
export function EquipmentFields({ value, onChange }: { value: EquipmentSetting; onChange: (v: EquipmentSetting) => void }) {
  const placeId = useId();
  const itemsId = useId();
  const toggle = (item: (typeof EQUIPMENT_ITEMS)[number], on: boolean) =>
    onChange({ ...value, items: normaliseItems(on ? [...value.items, item] : value.items.filter((i) => i !== item)) });

  return (
    <>
      <div className="grid gap-1.5">
        <p id={placeId} className="text-[15px] leading-5 font-medium">
          Place
        </p>
        <div role="radiogroup" aria-labelledby={placeId} className={chipRowWrap}>
          {PLACES.map((p) => (
            <label key={p} className={cn(chipClasses({ selected: value.place === p }), "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2")}>
              <input
                type="radio"
                name={placeId}
                value={p}
                checked={value.place === p}
                onChange={() => onChange({ place: p, items: defaultsForPlace(p) })}
                className="sr-only"
              />
              {PLACE_LABELS[p]}
            </label>
          ))}
        </div>
        <p className={caption}>{PLACE_HINTS[value.place]} Choosing a place ticks its usual equipment; change any of it below.</p>
      </div>
      <fieldset className="grid gap-1">
        <legend id={itemsId} className="mb-1 text-[15px] leading-5 font-medium">
          Equipment you have
        </legend>
        <div className="grid grid-cols-1 divide-y divide-border/70 min-[420px]:grid-cols-2 min-[420px]:divide-y-0">
          {EQUIPMENT_ITEMS.map((item) => (
            <label key={item} className="flex min-h-11 cursor-pointer items-center gap-3 py-1">
              <input
                type="checkbox"
                checked={value.items.includes(item)}
                onChange={(e) => toggle(item, e.target.checked)}
                className="size-5 shrink-0 rounded-[5px] accent-(--brand)"
              />
              <span className="min-w-0 text-[15px] leading-5">{ITEM_LABELS[item]}</span>
            </label>
          ))}
        </div>
        <p className={caption}>Bodyweight moves are always included. Exercises that need something you don&apos;t have are left out of new plans where there&apos;s another option.</p>
      </fieldset>
    </>
  );
}

/** After saving changed equipment: ask before rebuilding the plan (new plan version; routines are never changed). */
export function RebuildOffer({ onDismiss }: { onDismiss: () => void }) {
  const [done, setDone] = useState(false);
  // The button stays mounted after it succeeds so its result message stays; the question around it goes.
  return (
    <section
      aria-labelledby={done ? undefined : "ws-rebuild"}
      aria-label={done ? "Plan rebuild" : undefined}
      className={cn("grid gap-3", !done && "rounded-2xl border border-border/70 bg-card p-4 shadow-card")}
      data-testid="rebuild-offer"
    >
      {!done && (
        <div className="grid gap-1">
          <h2 id="ws-rebuild" className="text-base font-semibold">
            Rebuild my plan?
          </h2>
          <p className={caption}>
            Your current plan was built for different equipment. Rebuilding saves a new plan version with exercises you can do here; your previous version and
            your routines stay as they are.
          </p>
        </div>
      )}
      <RebuildPlanButton onSuccess={() => setDone(true)} />
      {!done && (
        <Button type="button" variant="outline" onClick={onDismiss}>
          Not now
        </Button>
      )}
    </section>
  );
}
