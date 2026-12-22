"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { errorText } from "@/components/food/surfaces";
import { Button } from "@/components/ui/button";
import { logMealPlan } from "./actions";

export function LogPlanButton({ date, picks }: { date: string; picks: { slot: string; kind: string; ref: string; portion: number }[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-1">
      <Button
        size="lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await logMealPlan({ date, picks });
            if (!r.ok) return setError(r.error);
            router.push(`/food?date=${date}`);
            router.refresh();
          })
        }
      >
        {pending ? "Logging…" : "Log this plan"}
      </Button>
      {error && (
        <p role="alert" className={errorText}>
          {error}
        </p>
      )}
    </div>
  );
}
