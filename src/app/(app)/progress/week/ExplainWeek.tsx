"use client";

import { CircleAlert, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { explainWeek } from "./actions";

/** On request, the AI writes a few sentences from the numbers above (it never changes them). */
export function ExplainWeek({ weekStart, available }: { weekStart: string; available: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!available) return null;
  return (
    <section className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card" aria-label="Coach summary">
      {text ? (
        <p className="text-sm whitespace-pre-line">{text}</p>
      ) : (
        <Button
          variant="tonal"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await explainWeek({ weekStart });
              if (r.ok) setText(r.text);
              else setError(r.error);
            })
          }
        >
          <Sparkles aria-hidden /> {pending ? "Writing…" : "Explain my week"}
        </Button>
      )}
      {error && (
        <p role="alert" className="flex items-start gap-1 text-[13px] leading-[18px] font-medium text-danger-text">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      )}
      <p className="text-[13px] leading-[18px] text-muted-foreground">Written by AI from the numbers above.</p>
    </section>
  );
}
