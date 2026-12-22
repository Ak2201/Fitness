"use client";

import { Ban, ChevronDown, TrendingUp, X } from "lucide-react";
import { createContext, useContext, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { DISCLAIMER } from "@/lib/config";
import type { PlateauHint as Hint } from "@/lib/training/plateau";
import { dismiss, isDismissed, parseDismissStore, PLATEAU_DISMISS_KEY } from "@/lib/training/plateauDismiss";
import { cn } from "@/lib/utils";

/**
 * Plateau hints for the live logger (Phase 16). The log page computes them on the server and wraps the logger in
 * <PlateauHintsProvider>; each exercise card renders <PlateauHint slug>. "Not now" hides one exercise's hint for two
 * weeks on this device (localStorage holds the slug and an expiry time, nothing else).
 * Phase 17: `avoided` lists plan exercises on the avoid list that had no similar swap; they get a small note (always
 * shown, not dismissible: it's a fact about the workout, not a tip).
 */
const Ctx = createContext<{ hints: Readonly<Record<string, Hint>>; avoided: readonly string[] }>({ hints: {}, avoided: [] });

export function PlateauHintsProvider({
  hints,
  avoided = [],
  children,
}: {
  hints: Readonly<Record<string, Hint>>;
  avoided?: readonly string[];
  children: ReactNode;
}) {
  return <Ctx.Provider value={{ hints, avoided }}>{children}</Ctx.Provider>;
}

function AvoidListNote() {
  return (
    <p
      className="mt-2 flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-[13px] leading-[18px] text-muted-foreground"
      data-testid="avoid-list-note"
    >
      <Ban className="mt-px size-4 shrink-0 text-warning-text" aria-hidden />
      <span>On your avoid list. There was no similar exercise to swap in; use Replace exercise in the exercise menu to pick another.</span>
    </p>
  );
}

const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
function readStore(): string | null {
  try {
    return window.localStorage.getItem(PLATEAU_DISMISS_KEY);
  } catch {
    return null;
  }
}
/** Hidden during server render and hydration, so a dismissed hint never flashes. */
const SERVER = "__server__";

export function PlateauHint({ slug }: { slug: string }) {
  const { hints, avoided } = useContext(Ctx);
  const isAvoided = avoided.includes(slug);
  return (
    <>
      {isAvoided && <AvoidListNote />}
      <PlateauHintLine slug={slug} hint={hints[slug]} />
    </>
  );
}

function PlateauHintLine({ slug, hint }: { slug: string; hint: Hint | undefined }) {
  const state = useSyncExternalStore(
    subscribe,
    () => {
      const now = Date.now();
      return isDismissed(parseDismissStore(readStore(), now), slug, now) ? "hidden" : "shown";
    },
    () => SERVER,
  );
  const [open, setOpen] = useState(false);
  const panelId = useId();
  if (!hint || state !== "shown") return null;

  const hide = () => {
    const t = Date.now();
    try {
      window.localStorage.setItem(PLATEAU_DISMISS_KEY, JSON.stringify(dismiss(parseDismissStore(readStore(), t), slug, t)));
    } catch {
      // Storage full or blocked: the hint simply stays.
    }
    listeners.forEach((l) => l());
  };

  return (
    <div className="mt-2 rounded-xl bg-surface-2 text-[13px] leading-[18px]" data-testid="plateau-hint">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-3 text-left text-muted-foreground"
        >
          <TrendingUp className="size-4 shrink-0 text-brand-text" aria-hidden />
          <span className="min-w-0 flex-1">
            Same best for {hint.stalledSessions} sessions ({hint.weeks} {hint.weeks === 1 ? "week" : "weeks"}). Ideas to move on
          </span>
          <ChevronDown
            className={cn("size-4 shrink-0 transition-transform duration-(--dur-fast) motion-reduce:transition-none", open && "rotate-180")}
            aria-hidden
          />
        </button>
        <button
          type="button"
          onClick={hide}
          aria-label="Hide this tip for 2 weeks"
          title="Not now"
          className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-surface-3"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {open && (
        <div id={panelId} className="grid gap-2 px-3 pb-3">
          <p>{hint.tip.text}</p>
          {hint.alternatives.length > 0 && (
            <p>
              <span className="font-medium">Or swap for a few weeks:</span> {hint.alternatives.map((a) => a.name).join(", ")}. Use Replace exercise in the
              exercise menu.
            </p>
          )}
          <p className="text-muted-foreground">{DISCLAIMER}</p>
        </div>
      )}
    </div>
  );
}
