"use client";

import { Share, SquarePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
    <aside className="animate-slide-up" aria-label="Install the app">
      <Card variant="tint" tone="info" className="relative gap-1 pr-12">
        <Button type="button" variant="ghost" size="icon-sm" onClick={dismiss} className="absolute top-1.5 right-1.5 text-muted-foreground" aria-label="Hide this tip">
          <X aria-hidden />
        </Button>
        <p className="text-[15px] leading-5 font-semibold">Use it like an app</p>
        {hint === "prompt" ? (
          <>
            <p className="text-muted-foreground">Install it for full-screen logging that works without signal at the gym.</p>
            <Button
              type="button"
              onClick={async () => {
                await promptEvent.current?.prompt();
                promptEvent.current = null;
                setHint(null);
              }}
              className="mt-2 w-fit"
            >
              Install app
            </Button>
          </>
        ) : (
          <p className="text-muted-foreground">
            {hint === "ios-other" ? "Open this page in Safari, then tap " : "Tap "}
            <Share className="inline size-4 align-text-bottom" aria-label="Share" /> Share, then{" "}
            <span className="font-medium whitespace-nowrap text-foreground">
              <SquarePlus className="inline size-4 align-text-bottom" aria-hidden /> Add to Home Screen
            </span>
            . It opens full-screen and keeps logging sets when the gym has no signal.
          </p>
        )}
      </Card>
    </aside>
  );
}
