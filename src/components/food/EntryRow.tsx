"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteEntry, updateEntryQuantity } from "@/app/(app)/food/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatQuantity } from "@/lib/food/nutrition";
import { SourceBadge } from "./SourceBadge";

export interface EntryView {
  id: string;
  name: string;
  brand: string | null;
  note: string | null;
  source: string;
  source_url: string | null;
  quantity: number;
  unit: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

/** One logged food. Tap to change the amount or delete it. */
export function EntryRow({ entry }: { entry: EntryView }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState(String(entry.quantity));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const amount = entry.unit === "g" ? `${formatQuantity(entry.quantity)} g` : `${formatQuantity(entry.quantity)} × ${entry.unit}`;

  const save = () =>
    start(async () => {
      const r = await updateEntryQuantity({ id: entry.id, quantity: Number(qty) });
      if (r.ok) {
        setOpen(false);
        setError(null);
        router.refresh();
      } else setError(r.error);
    });

  const remove = () =>
    start(async () => {
      const r = await deleteEntry({ id: entry.id });
      if (r.ok) router.refresh();
      else setError(r.error);
    });

  return (
    <li className="px-4 py-3">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start gap-3 text-left">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{entry.name}</p>
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            <span>{amount}</span>
            {entry.brand && <span>· {entry.brand}</span>}
            {entry.note && <span>· {entry.note}</span>}
            <SourceBadge source={entry.source} />
          </p>
        </div>
        <p className="shrink-0 font-medium tabular-nums">{Math.round(Number(entry.calories))} kcal</p>
      </button>

      {open && (
        <div className="mt-3 grid gap-3 rounded-lg bg-muted/50 p-3">
          <p className="text-sm tabular-nums text-muted-foreground">
            P {Number(entry.protein_g)} g · C {Number(entry.carbs_g)} g · F {Number(entry.fat_g)} g
            {entry.source_url && (
              <>
                {" · "}
                <a href={entry.source_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  View source
                </a>
              </>
            )}
          </p>
          <div className="flex items-end gap-2">
            <label className="grid flex-1 gap-1 text-sm">
              Amount ({entry.unit === "g" ? "g" : entry.unit})
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="h-10 bg-background text-base"
              />
            </label>
            <Button type="button" className="h-10" onClick={save} disabled={pending || !(Number(qty) > 0)}>
              Save
            </Button>
            <Button type="button" variant="destructive" className="h-10" onClick={remove} disabled={pending}>
              Delete
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
