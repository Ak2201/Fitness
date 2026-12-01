"use client";

import { Share, SquarePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { installHint, type InstallHint } from "@/lib/pwa/install";

const DISMISS_KEY = "install-tip-dismissed";
interface PromptEvent extends Event {
  prompt: () => Promise<void>;
}

function dismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/** "Add to Home Screen" card: Share-menu steps on iPhone, an Install button where the browser offers one. */
export function InstallTip() {
  const [hint, setHint] = useState<InstallHint>(null);
  const promptEvent = useRef<PromptEvent | null>(null);

  useEffect(() => {
    const compute = () => {
      if (dismissed()) return setHint(null);
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      setHint(installHint({ userAgent: navigator.userAgent, standalone, touchPoints: navigator.maxTouchPoints ?? 0, canPrompt: promptEvent.current !== null }));
    };
    const onPrompt = (e: Event) => {
      e.preventDefault();
      promptEvent.current = e as PromptEvent;
      compute();
    };
    const onInstalled = () => setHint(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const first = setTimeout(compute, 0);
    return () => {
      clearTimeout(first);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!hint) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Private mode: the card just comes back next visit.
    }
    setHint(null);
  };

  return (
    <aside className="animate-slide-up relative rounded-2xl border bg-card p-4 pr-11 text-sm" aria-label="Install the app">
      <button type="button" onClick={dismiss} className="absolute top-2 right-2 grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted" aria-label="Hide this tip">
        <X className="size-4" aria-hidden />
      </button>
      <p className="font-semibold">Use it like an app</p>
      {hint === "prompt" ? (
        <>
          <p className="mt-1 text-muted-foreground">Install it for full-screen logging that works without signal at the gym.</p>
          <button
            type="button"
            onClick={async () => {
              await promptEvent.current?.prompt();
              promptEvent.current = null;
              setHint(null);
            }}
            className="mt-3 h-10 rounded-xl bg-primary px-4 font-medium text-primary-foreground active:scale-95"
          >
            Install app
          </button>
        </>
      ) : (
        <p className="mt-1 text-muted-foreground">
          {hint === "ios-other" ? "Open this page in Safari, then tap " : "Tap "}
          <Share className="inline size-4 align-text-bottom" aria-label="Share" /> Share, then{" "}
          <span className="whitespace-nowrap font-medium text-foreground">
            <SquarePlus className="inline size-4 align-text-bottom" aria-hidden /> Add to Home Screen
          </span>
          . It opens full-screen and keeps logging sets when the gym has no signal.
        </p>
      )}
    </aside>
  );
}
