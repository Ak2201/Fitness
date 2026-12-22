"use client";

import { Check, Copy, Eye, KeyRound, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { LocalTime } from "@/components/LocalTime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { caption, cardSection, fieldErrorText, insetBlock } from "../styles";
import { createAccessToken, revokeAccessToken } from "./actions";

interface TokenRow {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  can_read: boolean;
}

export function TokenManager({ tokens }: { tokens: TokenRow[] }) {
  const router = useRouter();
  const [name, setName] = useState("iPhone");
  const [canRead, setCanRead] = useState(false);
  const [fresh, setFresh] = useState<{ token: string; canRead: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
      const r = await createAccessToken({ name, timezone, canRead });
      if (!r.ok) return setError(r.error);
      setFresh({ token: r.token, canRead });
      setCanRead(false);
      setCopied(false);
      router.refresh();
    });
  };
  const copy = async () => {
    if (!fresh) return;
    try {
      await navigator.clipboard.writeText(fresh.token);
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
    <section className={cardSection} aria-labelledby="keys-h">
      <div className="grid gap-1">
        <SectionHeader id="keys-h" icon={KeyRound} title="Your keys" />
        <p className="text-sm text-muted-foreground">
          A shortcut proves it&apos;s you with a key. Anyone with the key can log weight, food and activity to your account. Keys can&apos;t read
          anything unless you switch on &ldquo;Can read my data&rdquo; when you make one. Keep keys private and revoke one if a phone is lost.
        </p>
      </div>

      {fresh && (
        <Card variant="tint" tone="warning" role="status" className="gap-3">
          <p className="text-sm font-medium text-foreground">Copy your new key now. It won&apos;t be shown again.</p>
          <code className="block rounded-lg bg-card p-3 font-mono text-sm break-all select-all" aria-label="New key">
            {fresh.token}
          </code>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="flex-1 bg-card" onClick={copy}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : "Copy key"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setFresh(null)}>
              Done
            </Button>
          </div>
          <p className={caption}>
            In each shortcut, the Authorization header is: <span className="font-mono">Bearer</span> followed by a space and this key.
          </p>
          {fresh.canRead && <p className={caption}>This key can read your health data through the API. Treat it like a password.</p>}
        </Card>
      )}

      {tokens.length > 0 && (
        <ul className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/70">
          {tokens.map((t) => (
            <li key={t.id} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm">
              {confirming === t.id ? (
                <>
                  <span className="min-w-0 flex-1 basis-40">Revoke &quot;{t.name}&quot;? Shortcuts using it stop working.</span>
                  <span className="flex shrink-0 gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => setConfirming(null)}>
                      Keep
                    </Button>
                    <Button type="button" variant="destructive-solid" size="sm" disabled={pending} onClick={() => revoke(t.id)}>
                      Revoke
                    </Button>
                  </span>
                </>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 items-center gap-2 text-[15px] leading-5 font-medium">
                      <span className="min-w-0 truncate">{t.name}</span>
                      {t.can_read ? (
                        <Badge variant="warning">
                          <Eye aria-hidden /> Can read
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Write only</Badge>
                      )}
                    </p>
                    <p className={caption}>
                      <span className="font-mono">fp_{t.prefix}…</span> · made <LocalTime iso={t.created_at} /> · last used <LocalTime iso={t.last_used_at} />
                    </p>
                  </div>
                  <Button type="button" variant="destructive" size="icon-sm" onClick={() => setConfirming(t.id)} aria-label={`Revoke ${t.name}`}>
                    <Trash2 aria-hidden />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={create} className={`${insetBlock} grid gap-3`}>
        <div className="flex items-end gap-2">
          <div className="grid min-w-0 flex-1 gap-1.5">
            <Label htmlFor="key-name">New key for</Label>
            <Input id="key-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          </div>
          <Button type="submit" size="lg" disabled={pending || !name.trim()}>
            Make a key
          </Button>
        </div>
        {/* Read access (Phase 16): off by default; fixed for the key's life, so changing it means a new key. */}
        <label htmlFor="key-can-read" className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            id="key-can-read"
            type="checkbox"
            checked={canRead}
            onChange={(e) => setCanRead(e.target.checked)}
            aria-describedby="key-can-read-hint"
            className="mt-0.5 size-5 shrink-0 rounded-[6px] accent-(--brand)"
          />
          <span className="grid gap-0.5">
            <span className="font-medium text-foreground">Can read my data</span>
            <span id="key-can-read-hint" className={caption}>
              Lets the key fetch your workouts, weight, food and activity through the API. Off for Shortcuts that only log.
            </span>
          </span>
        </label>
      </form>
      {error && (
        <p role="alert" className={fieldErrorText}>
          {error}
        </p>
      )}
    </section>
  );
}
