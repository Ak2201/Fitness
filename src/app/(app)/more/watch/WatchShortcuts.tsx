"use client";

import { ChevronDown, Download, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusMessage } from "@/components/ui/status";
import { cn } from "@/lib/utils";
import { caption, cardSection, fieldErrorText } from "../styles";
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
    <section className={cardSection} aria-labelledby="watch-shortcuts-h">
      <div className="grid gap-1">
        <SectionHeader id="watch-shortcuts-h" icon={Zap} title="Watch Shortcuts" />
        <p className="text-sm text-muted-foreground">
          One Shortcut for your Apple Watch, nothing to install. Tap <strong>FitPlan</strong> on the watch: <strong>Log next set</strong> logs the
          next set of your workout at its target and starts a rest timer; <strong>What&apos;s next</strong> just shows it. If no workout is open, Log
          next set starts your plan&apos;s next session.
        </p>
      </div>

      {key ? (
        <div className="grid gap-3 text-sm">
          <a href={SHORTCUT_FILE} onClick={add} className={cn(buttonVariants({ size: "lg" }), "w-full")}>
            <Download aria-hidden /> Add FitPlan to my watch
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
            <StatusMessage tone="success" role="status">
              Key copied
            </StatusMessage>
          )}
          <details className={cn(caption, "group")}>
            <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1 rounded-lg text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
              Show the key
              <ChevronDown className="size-4 text-muted-foreground transition-transform duration-(--dur-base) group-open:rotate-180" aria-hidden />
            </summary>
            <code className="block rounded-lg bg-surface-2 p-3 font-mono text-sm break-all text-foreground select-all" aria-label="Watch key">
              {key}
            </code>
            <span className="mt-2 block">It&apos;s shown only now. If you lose it, set up again for a new one.</span>
          </details>
        </div>
      ) : (
        <form onSubmit={make} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="shortcut-password">Your password</Label>
            <Input id="shortcut-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={pending || !password}>
            {pending ? "Making a key…" : "Set up Watch Shortcuts"}
          </Button>
          <p className={caption}>Open this page on your iPhone (the one paired with your watch).</p>
        </form>
      )}
      {error && (
        <p role="alert" className={fieldErrorText}>
          {error}
        </p>
      )}
    </section>
  );
}
