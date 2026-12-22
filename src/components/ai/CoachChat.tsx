"use client";

import { Bot, CircleAlert, Send } from "lucide-react";
import { useRef, useState } from "react";
import { StickyActionBar } from "@/components/layout/StickyActionBar";
import { Button } from "@/components/ui/button";
import { chipClasses, chipRowWrap } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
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
    return <EmptyState icon={Bot}>AI isn&apos;t set up yet. Add ANTHROPIC_API_KEY to the server environment to turn on the coach.</EmptyState>;
  }

  return (
    <div className="grid gap-4">
      <p className="rounded-xl bg-surface-2 px-3 py-2.5 text-[13px] leading-[18px] text-muted-foreground">
        {DISCLAIMER} The coach uses your plan and recent logs, which are sent to Anthropic&apos;s API to answer. Chats aren&apos;t saved.
      </p>

      {messages.length === 0 ? (
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">Try asking:</p>
          <div className={chipRowWrap}>
            {STARTERS.map((s) => (
              <button key={s} type="button" onClick={() => send(s)} className={cn(chipClasses(), "h-auto min-h-9 shrink py-1.5 text-left")}>
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ol className="grid gap-3" aria-live="polite">
          {messages.map((m, i) =>
            m.role === "user" ? (
              <li key={i} className="ml-auto max-w-[85%] rounded-2xl bg-brand-soft px-3.5 py-2.5 text-foreground">
                <p className="text-sm break-words whitespace-pre-wrap">{m.content}</p>
              </li>
            ) : (
              <li key={i} className="flex max-w-[85%] items-start gap-2">
                <Bot className="mt-2.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
                <p className="min-w-0 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-sm break-words whitespace-pre-wrap">{m.content || (busy && i === messages.length - 1 ? "Thinking…" : "")}</p>
              </li>
            ),
          )}
        </ol>
      )}
      <div ref={endRef} />

      {error && (
        <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-danger-soft p-3.5 text-sm">
          <CircleAlert className="mt-px size-[18px] shrink-0 text-danger-text" aria-hidden />
          <span className="min-w-0">{error}</span>
        </p>
      )}

      <StickyActionBar>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2"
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
            className="min-h-11 min-w-0 flex-1 resize-none rounded-2xl bg-surface-2 px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground"
          />
          <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send">
            <Send aria-hidden />
          </Button>
        </form>
      </StickyActionBar>
    </div>
  );
}
