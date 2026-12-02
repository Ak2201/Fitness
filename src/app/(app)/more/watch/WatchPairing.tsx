"use client";

import { createClient } from "@supabase/supabase-js";
import { Check, Trash2, Watch } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabaseEnv } from "@/lib/supabase/env";
import { createWatchPairing, signOutWatch } from "./actions";

export interface DeviceRow {
  id: string;
  name: string;
  created_at: string;
  paired_at: string | null;
  last_seen_at: string | null;
}

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never";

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
      const { url, key } = supabaseEnv();
      // A separate client that doesn't touch this browser's own session.
      const auth = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "fitplan-watch-pairing" } });
      const { data, error: signInError } = await auth.auth.signInWithPassword({ email, password });
      setPassword("");
      if (signInError || !data.session) return setError("That password didn't work. Try again.");
      const r = await createWatchPairing({ accessToken: data.session.access_token, refreshToken: data.session.refresh_token, name });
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
      <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="pair-h">
        <div>
          <h2 id="pair-h" className="flex items-center gap-2 font-semibold">
            <Watch className="size-4" aria-hidden /> Pair a watch
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Open FitPlan on your watch, then confirm your password here to get a code. Type the code on the watch. Your password never goes on
            the watch.
          </p>
        </div>

        {code && pairedNow ? (
          <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/5 p-3 text-sm font-medium">
            <Check className="size-4 text-emerald-600" aria-hidden /> Paired. Your watch is ready.
          </div>
        ) : code && left > 0 ? (
          <div role="status" className="grid justify-items-center gap-2 rounded-lg border border-brand/40 bg-brand/5 p-4 text-center">
            <p className="text-sm text-muted-foreground">Type this code on your watch</p>
            <p className="font-mono text-4xl font-bold tracking-[0.15em] tabular-nums" aria-label={`Pairing code ${code.code.split("").join(" ")}`}>
              {code.code}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              Works once · expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </p>
            <Button type="button" variant="ghost" size="sm" onClick={() => signOut(code.deviceId)} disabled={pending}>
              Cancel
            </Button>
          </div>
        ) : (
          <form onSubmit={pair} className="grid gap-3">
            {code && <p className="text-sm text-destructive">That code expired. Make a new one.</p>}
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
            <Button type="submit" className="h-11 bg-brand text-brand-foreground hover:bg-brand/90" disabled={pending || !password}>
              {pending ? "Getting a code…" : "Get pairing code"}
            </Button>
          </form>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </section>

      <section className="grid gap-3 rounded-xl border bg-card p-4" aria-labelledby="watches-h">
        <h2 id="watches-h" className="font-semibold">
          Your watches
        </h2>
        {paired.length === 0 ? (
          <p className="text-sm text-muted-foreground">No watches paired yet.</p>
        ) : (
          <ul className="divide-y">
            {paired.map((d) => (
              <li key={d.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{d.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Paired {when(d.paired_at)} · last used {when(d.last_seen_at)}
                  </p>
                </div>
                {confirming === d.id ? (
                  <div className="flex gap-1">
                    <Button type="button" size="sm" variant="destructive" onClick={() => signOut(d.id)} disabled={pending}>
                      Sign out
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                      Keep
                    </Button>
                  </div>
                ) : (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(d.id)} aria-label={`Sign out ${d.name}`}>
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">Signing a watch out stops it at once. Its logged workouts stay.</p>
      </section>
    </>
  );
}
