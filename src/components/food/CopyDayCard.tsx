"use client";

import { Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { copyFood } from "@/app/(app)/food/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { caption, errorText } from "./surfaces";

/** Shown on an empty day: one tap copies everything from the day before. */
export function CopyDayCard({ fromDate, toDate, label, count, kcal }: { fromDate: string; toDate: string; label: string; count: number; kcal: number }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Card variant="outline" className="flex-row flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-5 font-medium">Eating the same as {label.toLowerCase()}?</p>
        <p className={`${caption} tabular-nums`}>
          {count} {count === 1 ? "item" : "items"} · {Math.round(kcal).toLocaleString("en-US")} kcal
        </p>
        {error && (
          <p role="alert" className={errorText}>
            {error}
          </p>
        )}
      </div>
      <Button
        type="button"
        variant="tonal"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await copyFood({ fromDate, toDate, meal: null });
            if (r.ok) router.refresh();
            else setError(r.error);
          })
        }
      >
        <Copy aria-hidden /> {pending ? "Copying…" : `Copy ${label.toLowerCase()}`}
      </Button>
    </Card>
  );
}
