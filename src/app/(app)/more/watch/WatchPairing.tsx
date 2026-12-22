"use client";

import { Trash2, Watch, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { LocalTime } from "@/components/LocalTime";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusMessage } from "@/components/ui/status";
import { caption, cardSection, fieldErrorText } from "../styles";
import { createWatchPairing, signOutWatch } from "./actions";
import { openSeparateSession } from "./separateSession";

export interface DeviceRow {
  id: string;
  name: string;
  created_at: string;
  paired_at: string | null;
  last_seen_at: string | null;
  kind: string;
}

/**
 * Pairing: you confirm your password here (never on the watch); a separate sign-in session is opened for the
 * watch and handed over with a one-time code that you type on the watch.
 */
export function WatchPairing({ email, devices }: { email: string | null; devices: DeviceRow[] }) {
  const router = useRouter();
  const [name, setName] = useState("Apple Watch");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState<{ code: string; deviceId: string; expiresAt: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const pairedNow = code ? devices.find((d) => d.id === code.deviceId)?.paired_at : null;
  const left = code ? Math.max(0, Math.round((code.expiresAt - now) / 1000)) : 0;

  // While a code is showing, check every few seconds whether the watch has used it.
  useEffect(() => {
    if (!code || pairedNow) return;
    const t = setInterval(() => {
      setNow(Date.now());
      router.refresh();
    }, 4000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(t);
      clearInterval(tick);
    };
  }, [code, pairedNow, router]);

  const pair = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return setError("Couldn't read your email. Log out and back in, then try again.");
    start(async () => {
      setError(null);
      const session = await openSeparateSession(email, password);
      setPassword("");
      if (!session) return setError("That password didn't work. Try again.");
      const r = await createWatchPairing({ ...session, name });
      if (!r.ok) return setError(r.error);
      setCode({ code: r.code, deviceId: r.deviceId, expiresAt: Date.parse(r.expiresAt) });
      setNow(Date.now());
      router.refresh();
    });
  };

  const signOut = (id: string) =>
    start(async () => {
      const r = await signOutWatch({ id });
      setConfirming(null);
      if (!r.ok) setError(r.error);
      if (code?.deviceId === id) setCode(null);
      router.refresh();
    });

  const paired = devices.filter((d) => d.paired_at);

  return (
    <>
      <section className={cardSection} aria-labelledby="pair-h">
        <div className="grid gap-1">
          <SectionHeader id="pair-h" icon={Watch} title="Pair a watch" />
          <p className="text-sm text-muted-foreground">
            Open FitPlan on your watch, then confirm your password here to get a code. Type the code on the watch. Your password never goes on
            the watch.
          </p>
        </div>

        {code && pairedNow ? (
          <StatusMessage tone="success" role="status">
            Paired. Your watch is ready.
          </StatusMessage>
        ) : code && left > 0 ? (
          <Card variant="inset" role="status" className="items-center gap-2 text-center">
            <p className="text-sm text-muted-foreground">Type this code on your watch</p>
            <p className="font-mono text-3xl font-semibold tracking-[0.2em] text-foreground tabular-nums" aria-label={`Pairing code ${code.code.split("").join(" ")}`}>
              {code.code}
            </p>
            <p className={`${caption} tabular-nums`}>
              Works once · expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </p>
            <Button type="button" variant="ghost" onClick={() => signOut(code.deviceId)} disabled={pending}>
              Cancel
            </Button>
          </Card>
        ) : (
          <form onSubmit={pair} className="grid gap-4">
            {code && <p className={fieldErrorText}>That code expired. Make a new one.</p>}
            <div className="grid gap-1.5">
              <Label htmlFor="watch-name">Watch name</Label>
              <Input id="watch-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="watch-password">Your password</Label>
              <Input
                id="watch-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={pending || !password}>
              {pending ? "Getting a code…" : "Get pairing code"}
            </Button>
          </form>
        )}
        {error && (
          <p role="alert" className={fieldErrorText}>
            {error}
          </p>
        )}
      </section>

      <section className={cardSection} aria-labelledby="watches-h">
        <SectionHeader id="watches-h" title="Your watches and keys" />
        {paired.length === 0 ? (
          <EmptyState icon={Watch} compact>
            No watches paired or Shortcut keys yet.
          </EmptyState>
        ) : (
          <ul className="-my-2 divide-y divide-border/70">
            {paired.map((d) => (
              <li key={d.id} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                <IconTile>{d.kind === "shortcut" ? <Zap /> : <Watch />}</IconTile>
                <div className="min-w-0 flex-1 basis-32">
                  <p className="truncate text-[15px] leading-5 font-medium">{d.name}</p>
                  <p className={caption}>
                    {d.kind === "shortcut" ? "Key made" : "Paired"} <LocalTime iso={d.paired_at} /> · last used <LocalTime iso={d.last_seen_at} />
                  </p>
                </div>
                {confirming === d.id ? (
                  <div className="flex shrink-0 gap-2">
                    <Button type="button" size="sm" variant="destructive-solid" onClick={() => signOut(d.id)} disabled={pending}>
                      Sign out
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(null)}>
                      Keep
                    </Button>
                  </div>
                ) : (
                  <Button type="button" size="icon-sm" variant="destructive" onClick={() => setConfirming(d.id)} aria-label={`Sign out ${d.name}`}>
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className={caption}>Signing a watch or key out stops it at once. Its logged workouts stay.</p>
      </section>
    </>
  );
}
