"use client";

import { History, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ListGroup } from "@/components/ui/list";
import { StatusMessage } from "@/components/ui/status";
import type { ImportBatchSummary } from "@/lib/workouts/csvImport";
import { formatImportDate } from "./format";
import { undoImport } from "./actions";

/** Imports done before, each with its own undo (asks once before deleting). */
export function EarlierImports({ batches }: { batches: ImportBatchSummary[] }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (batches.length === 0) return null;

  const undo = (batchId: string) =>
    start(async () => {
      const r = await undoImport({ batchId });
      setConfirming(null);
      if (!r.ok) return setMessage({ tone: "error", text: r.error });
      setMessage({ tone: "success", text: `Removed ${r.deleted} imported ${r.deleted === 1 ? "workout" : "workouts"}.` });
      router.refresh();
    });

  return (
    <section aria-labelledby="earlier-imports-h" className="grid gap-2">
      <h2 id="earlier-imports-h" className="type-overline px-1 text-muted-foreground">
        Earlier imports
      </h2>
      <ListGroup aria-labelledby="earlier-imports-h">
        {batches.map((b) => (
          <li key={b.batchId} className="grid gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <History className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] leading-5 font-medium">
                  {b.workouts} {b.workouts === 1 ? "workout" : "workouts"}
                </p>
                <p className="truncate text-[13px] leading-[18px] text-muted-foreground">
                  {b.firstDate === b.lastDate ? formatImportDate(b.firstDate) : `${formatImportDate(b.firstDate)} – ${formatImportDate(b.lastDate)}`}
                </p>
              </div>
              {confirming !== b.batchId && (
                <Button variant="outline" size="sm" className="h-11" onClick={() => setConfirming(b.batchId)} disabled={pending} aria-label={`Undo import of ${b.workouts} workouts`}>
                  <Undo2 aria-hidden /> Undo
                </Button>
              )}
            </div>
            {confirming === b.batchId && (
              <div role="group" aria-label="Confirm undo" className="grid gap-2 rounded-xl bg-surface-2 p-3">
                <p className="text-sm">Delete these {b.workouts} imported workouts and their sets? Custom exercises it created stay in your library.</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setConfirming(null)} disabled={pending}>
                    Keep them
                  </Button>
                  <Button variant="destructive-solid" className="flex-1" onClick={() => undo(b.batchId)} disabled={pending}>
                    {pending ? "Removing…" : "Delete workouts"}
                  </Button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ListGroup>
      {message && (
        <StatusMessage tone={message.tone} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </StatusMessage>
      )}
    </section>
  );
}
