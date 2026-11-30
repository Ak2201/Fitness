"use client";

import { Bot, Send } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DISCLAIMER } from "@/lib/config";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

const STARTERS = ["Am I on track this week?", "What should I eat after badminton?", "Why has my weight stalled?", "How much protein do I still need today?"];

/** Chat with the coach. History lives only in this page (cleared on reload). */
export function CoachChat({ enabled }: { enabled: boolean }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || busy) return;
    const history: Msg[] = [...messages, { role: "user", content }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/coach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history }) });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        setError(body.error ?? "The coach couldn't answer right now.");
        setMessages(history);
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let reply = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        reply += decoder.decode(value, { stream: true });
        setMessages([...history, { role: "assistant", content: reply }]);
        endRef.current?.scrollIntoView({ block: "end" });
      }
    } catch {
      setError("Couldn't reach the coach. Check your connection.");
      setMessages(history);
    } finally {
      setBusy(false);
    }
  };

  if (!enabled) {
    return <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">AI isn&apos;t set up yet. Add ANTHROPIC_API_KEY to the server environment to turn on the coach.</p>;
  }

  return (
    <div className="grid gap-4">
      <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        {DISCLAIMER} The coach uses your plan and recent logs, which are sent to Anthropic&apos;s API to answer. Chats aren&apos;t saved.
      </p>

      {messages.length === 0 ? (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">Try asking:</p>
          <div className="flex flex-wrap gap-2">
            {STARTERS.map((s) => (
              <button key={s} type="button" onClick={() => send(s)} className="rounded-full border bg-card px-3 py-1.5 text-sm transition-colors hover:bg-muted">
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ol className="grid gap-3" aria-live="polite">
          {messages.map((m, i) => (
            <li key={i} className={m.role === "user" ? "ml-10 justify-self-end" : "mr-6"}>
              <div className={m.role === "user" ? "rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-primary-foreground" : "flex gap-2"}>
                {m.role === "assistant" && <Bot className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden />}
                <p className={m.role === "assistant" ? "whitespace-pre-wrap rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2 text-sm" : "whitespace-pre-wrap text-sm"}>
                  {m.content || (busy && i === messages.length - 1 ? "Thinking…" : "")}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <div ref={endRef} />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="sticky bottom-20 flex gap-2 rounded-xl border bg-background p-2 md:bottom-4"
      >
        <label htmlFor="coach-input" className="sr-only">
          Message the coach
        </label>
        <textarea
          id="coach-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="Ask about your plan, food or training"
          className="min-h-10 flex-1 resize-none rounded-lg bg-transparent px-2 py-2 text-base outline-none"
        />
        <Button type="submit" size="icon-lg" disabled={busy || !input.trim()} aria-label="Send">
          <Send aria-hidden />
        </Button>
      </form>
    </div>
  );
}
