"use client";

import { Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { copyFood } from "@/app/(app)/food/actions";

/** Shown on an empty day: one tap copies everything from the day before. */
export function CopyDayCard({ fromDate, toDate, label, count, kcal }: { fromDate: string; toDate: string; label: string; count: number; kcal: number }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed bg-card px-4 py-3">
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium">Eating the same as {label.toLowerCase()}?</p>
        <p className="text-muted-foreground tabular-nums">
          {count} {count === 1 ? "item" : "items"} · {Math.round(kcal).toLocaleString("en-US")} kcal
        </p>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await copyFood({ fromDate, toDate, meal: null });
            if (r.ok) router.refresh();
            else setError(r.error);
          })
        }
        className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-sm font-medium text-primary-foreground active:scale-95"
      >
        <Copy className="size-4" aria-hidden /> {pending ? "Copying…" : `Copy ${label.toLowerCase()}`}
      </button>
    </div>
  );
}
