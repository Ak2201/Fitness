"use client";

import { MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";
import { DISCLAIMER } from "@/lib/config";

type State = { kind: "idle" } | { kind: "loading" } | { kind: "done"; text: string } | { kind: "error"; error: string };

/** The model is asked to end with the disclaimer; the card always shows it itself, so drop the model's copy. */
export function tidyReview(text: string): string[] {
  return text
    .split(DISCLAIMER)
    .join("")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * "Ask coach about this workout" on a finished workout (Phase 16). The server rebuilds the numbers and the AI words
 * them; nothing but the workout id leaves the browser. `aiEnabled` comes from the server (the API key is set).
 */
export function WorkoutReview({ workoutId, aiEnabled }: { workoutId: string; aiEnabled: boolean }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  const ask = async () => {
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/ai/workout-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workoutId }),
      });
      const body = (await res.json().catch(() => null)) as { text?: string; error?: string } | null;
      if (res.ok && body?.text) setState({ kind: "done", text: body.text });
      else setState({ kind: "error", error: body?.error ?? "The coach couldn't review this workout. Please try again." });
    } catch {
      setState({ kind: "error", error: "You seem to be offline. Try again when you have signal." });
    }
  };

  return (
    <section aria-labelledby="workout-review-h" className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 text-sm shadow-card">
      <h2 id="workout-review-h" className="flex items-center gap-2 text-base font-semibold">
        <MessageCircle className="size-[18px] shrink-0 text-brand-text" aria-hidden /> Coach&apos;s review
      </h2>
      {!aiEnabled ? (
        <p className="text-muted-foreground">AI isn&apos;t set up yet, so the coach can&apos;t review workouts. Everything else on this page works as usual.</p>
      ) : state.kind === "done" ? (
        <div className="grid gap-2" aria-live="polite">
          {tidyReview(state.text).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <p className="text-[13px] leading-[18px] text-muted-foreground">Numbers worked out by the app; words by AI. {DISCLAIMER}</p>
        </div>
      ) : (
        <>
          <p className="text-muted-foreground">Get a short take on this workout: what went well against last time, and one thing to try next.</p>
          <div className="empty:hidden">
            {state.kind === "error" && (
              <StatusMessage tone="error" role="alert">
                {state.error}
              </StatusMessage>
            )}
          </div>
          <Button type="button" variant="tonal" size="lg" onClick={ask} disabled={state.kind === "loading"} aria-busy={state.kind === "loading"}>
            <MessageCircle aria-hidden /> {state.kind === "loading" ? "Reviewing…" : "Ask coach about this workout"}
          </Button>
        </>
      )}
    </section>
  );
}
