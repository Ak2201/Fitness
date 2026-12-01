"use client";

import { Check, Copy, KeyRound, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createAccessToken, revokeAccessToken } from "./actions";

interface TokenRow {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
}

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "never";

export function TokenManager({ tokens }: { tokens: TokenRow[] }) {
  const router = useRouter();
  const [name, setName] = useState("iPhone");
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
      const r = await createAccessToken({ name, timezone });
      if (!r.ok) return setError(r.error);
      setFresh(r.token);
      setCopied(false);
      router.refresh();
    });
  };
  const copy = async () => {
    if (!fresh) return;
    try {
      await navigator.clipboard.writeText(fresh);
      setCopied(true);
    } catch {
      setError("Couldn't copy automatically. Press and hold the key to select it.");
    }
  };
  const revoke = (id: string) =>
    start(async () => {
      const r = await revokeAccessToken({ id });
      setConfirming(null);
      if (!r.ok) setError(r.error);
      router.refresh();
    });

  return (
    <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="keys-h">
      <div>
        <h2 id="keys-h" className="flex items-center gap-2 font-semibold">
          <KeyRound className="size-4" aria-hidden /> Your keys
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A shortcut proves it&apos;s you with a key. Anyone with the key can log weight, food and activity to your account (but can&apos;t read
          anything), so keep it private and revoke it if a phone is lost.
        </p>
      </div>

      {fresh && (
        <div role="status" className="grid gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/5 p-3">
          <p className="text-sm font-medium">Copy your new key now. It won&apos;t be shown again.</p>
          <code className="block select-all break-all rounded-md bg-background p-2 font-mono text-xs" aria-label="New key">
            {fresh}
          </code>
          <div className="flex gap-2">
            <Button type="button" className="h-10 flex-1" onClick={copy}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : "Copy key"}
            </Button>
            <Button type="button" variant="ghost" className="h-10" onClick={() => setFresh(null)}>
              Done
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            In each shortcut, the Authorization header is: <span className="font-mono">Bearer</span> followed by a space and this key.
          </p>
        </div>
      )}

      {tokens.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {tokens.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              {confirming === t.id ? (
                <>
                  <span className="flex-1">Revoke &quot;{t.name}&quot;? Shortcuts using it stop working.</span>
                  <button type="button" className="h-9 rounded-lg border px-3" onClick={() => setConfirming(null)}>
                    Keep
                  </button>
                  <button type="button" className="h-9 rounded-lg bg-destructive px-3 text-white" disabled={pending} onClick={() => revoke(t.id)}>
                    Revoke
                  </button>
                </>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{t.name}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">fp_{t.prefix}…</span> · made {when(t.created_at)} · last used {when(t.last_used_at)}
                    </p>
                  </div>
                  <button type="button" onClick={() => setConfirming(t.id)} className="grid size-10 place-items-center text-muted-foreground" aria-label={`Revoke ${t.name}`}>
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={create} className="flex items-end gap-2">
        <div className="grid flex-1 gap-1.5">
          <Label htmlFor="key-name">New key for</Label>
          <Input id="key-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="h-11 text-base" />
        </div>
        <Button type="submit" className="h-11" disabled={pending || !name.trim()}>
          Make a key
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
