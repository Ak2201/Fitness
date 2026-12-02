"use client";

import { Check, Download, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { createShortcutKey } from "./actions";
import { openSeparateSession } from "./separateSession";

/** The signed "FitPlan" Shortcut (scripts/make-watch-shortcuts.mjs). It asks for the key once, when it's added. */
const SHORTCUT_FILE = "/shortcuts/FitPlan.shortcut";

/**
 * Watch Shortcut set-up: confirm your password (here, on the phone), then one tap copies the key and opens the
 * Shortcut in the Shortcuts app; paste and tap Add Shortcut. It appears on the Apple Watch by itself.
 */
export function WatchShortcuts({ email }: { email: string | null }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [key, setKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const make = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return setError("Couldn't read your email. Log out and back in, then try again.");
    start(async () => {
      setError(null);
      const session = await openSeparateSession(email, password);
      setPassword("");
      if (!session) return setError("That password didn't work. Try again.");
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
      const r = await createShortcutKey({ ...session, timezone });
      if (!r.ok) return setError(r.error);
      setKey(r.key);
      setCopied(false);
      router.refresh();
    });
  };

  /** Copies the key, then opens the Shortcut file (iOS hands it to the Shortcuts app). */
  const add = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!key) return;
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
    } catch {
      setCopied(false);
      setError("Couldn't copy the key automatically: press and hold it below to copy it, then tap the button again.");
      return;
    }
    // A file download, not a page: a full URL hands it to iOS (which opens Shortcuts).
    window.location.assign(new URL(SHORTCUT_FILE, window.location.origin).href);
  };

  return (
    <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="watch-shortcuts-h">
      <div>
        <h2 id="watch-shortcuts-h" className="flex items-center gap-2 font-semibold">
          <Zap className="size-4" aria-hidden /> Watch Shortcuts
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          One Shortcut for your Apple Watch, nothing to install. Tap <strong>FitPlan</strong> on the watch: <strong>Log next set</strong> logs the
          next set of your workout at its target and starts a rest timer; <strong>What&apos;s next</strong> just shows it. If no workout is open, Log
          next set starts your plan&apos;s next session.
        </p>
      </div>

      {key ? (
        <div className="grid gap-3 text-sm">
          <a
            href={SHORTCUT_FILE}
            onClick={add}
            className={cn(buttonVariants(), "h-12 gap-2 bg-brand text-base text-brand-foreground hover:bg-brand/90")}
          >
            <Download className="size-5" aria-hidden /> Add FitPlan to my watch
          </a>
          <ol className="grid list-decimal gap-1 pl-5 text-muted-foreground">
            <li>Tap the button: your key is copied and the Shortcuts app opens.</li>
            <li>
              Tap the key field and choose <strong>Paste</strong>, then tap <strong>Add Shortcut</strong>.
            </li>
            <li>
              Done: open <strong>Shortcuts</strong> on your watch and tap <strong>FitPlan</strong> (or add it to a watch face).
            </li>
          </ol>
          {copied && (
            <p role="status" className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <Check className="size-4" aria-hidden /> Key copied
            </p>
          )}
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">Show the key</summary>
            <code className="mt-2 block select-all break-all rounded-md bg-background p-2 font-mono" aria-label="Watch key">
              {key}
            </code>
            <span className="mt-1 block">It&apos;s shown only now. If you lose it, set up again for a new one.</span>
          </details>
        </div>
      ) : (
        <form onSubmit={make} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="shortcut-password">Your password</Label>
            <Input id="shortcut-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <Button type="submit" className="h-11 bg-brand text-brand-foreground hover:bg-brand/90" disabled={pending || !password}>
            {pending ? "Making a key…" : "Set up Watch Shortcuts"}
          </Button>
          <p className="text-xs text-muted-foreground">Open this page on your iPhone (the one paired with your watch).</p>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
