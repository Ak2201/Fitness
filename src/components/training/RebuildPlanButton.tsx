"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { rebuildPlanForEquipment } from "@/app/(app)/more/workout-settings/actions";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";

/**
 * "Rebuild my plan" (Phase 19): a new plan version built with your saved equipment. The server reads everything
 * itself; this sends nothing. Shows the result in place.
 */
export function RebuildPlanButton({ variant = "default", children }: { variant?: "default" | "tonal"; children?: React.ReactNode }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: true; planId: string } | { ok: false; error: string } | null>(null);

  if (result?.ok) {
    return (
      <StatusMessage tone="success" role="status">
        Your plan was rebuilt for your equipment.{" "}
        <Link href={`/plan/${result.planId}`} className="font-medium underline underline-offset-4">
          See your plan
        </Link>
      </StatusMessage>
    );
  }
  return (
    <div className="grid gap-2">
      {result && !result.ok && (
        <StatusMessage tone="error" role="alert">
          {result.error}
        </StatusMessage>
      )}
      <Button type="button" variant={variant} disabled={pending} onClick={() => start(async () => setResult(await rebuildPlanForEquipment()))}>
        <RefreshCw aria-hidden /> {pending ? "Rebuilding…" : (children ?? "Rebuild my plan")}
      </Button>
    </div>
  );
}
