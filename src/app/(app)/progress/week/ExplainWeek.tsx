"use client";

import { Sparkles } from "lucide-react";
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
    <section className="grid gap-2 rounded-xl border bg-card p-4" aria-label="Coach summary">
      {text ? (
        <p className="whitespace-pre-line text-sm">{text}</p>
      ) : (
        <Button
          variant="outline"
          className="h-11"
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
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">Written by AI from the numbers above.</p>
    </section>
  );
}
