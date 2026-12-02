"use client";

import { Check, Copy, Download, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { createShortcutKey } from "./actions";
import { openSeparateSession } from "./separateSession";

/** The signed Shortcut files (scripts/make-watch-shortcuts.mjs). They ask for the key when you add them. */
const WATCH_SHORTCUTS = [
  { file: "/shortcuts/FitPlan-Log-next-set.shortcut", name: "Log next set", what: "Shows the next set and its target. Tap Done (or change the reps) to log it; a rest timer starts." },
  { file: "/shortcuts/FitPlan-Whats-next.shortcut", name: "What's next", what: "Shows the next set without logging anything." },
] as const;

/**
 * Watch Shortcuts set-up: confirm your password (here, on the phone), copy the key, add the two Shortcuts with one
 * tap each and paste the key when Shortcuts asks. They appear on the Apple Watch by themselves.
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

  const copy = async () => {
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
    } catch {
      setError("Couldn't copy automatically. Press and hold the key to select it.");
    }
  };

  return (
    <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="watch-shortcuts-h">
      <div>
        <h2 id="watch-shortcuts-h" className="flex items-center gap-2 font-semibold">
          <Zap className="size-4" aria-hidden /> Watch Shortcuts
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Two Shortcuts for your Apple Watch, nothing to install: <strong>Log next set</strong> logs the next set of your workout at its target and
          starts a rest timer; <strong>What&apos;s next</strong> just shows it. If no workout is open, Log next set starts your plan&apos;s next session.
        </p>
      </div>

      {key ? (
        <ol className="grid gap-3 text-sm">
          <li className="grid gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/5 p-3">
            <p className="font-medium">1. Copy your watch key (shown only once)</p>
            <code className="block select-all break-all rounded-md bg-background p-2 font-mono text-xs" aria-label="Watch key">
              {key}
            </code>
            <Button type="button" className="h-10" onClick={copy}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : "Copy key"}
            </Button>
          </li>
          <li className="grid gap-2">
            <p className="font-medium">2. Add each Shortcut on this iPhone, and paste the key when it asks</p>
            {WATCH_SHORTCUTS.map((s) => (
              <a key={s.file} href={s.file} className={cn(buttonVariants({ variant: "outline" }), "h-auto justify-start gap-3 py-2.5 text-left whitespace-normal")}>
                <Download className="size-4 shrink-0" aria-hidden />
                <span>
                  <span className="block font-medium">Add &quot;{s.name}&quot;</span>
                  <span className="block text-xs text-muted-foreground">{s.what}</span>
                </span>
              </a>
            ))}
          </li>
          <li className="text-muted-foreground">
            3. That&apos;s it: open <strong>Shortcuts</strong> on your Apple Watch. To start one with a tap, add the Shortcuts complication to your
            watch face.
          </li>
        </ol>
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
