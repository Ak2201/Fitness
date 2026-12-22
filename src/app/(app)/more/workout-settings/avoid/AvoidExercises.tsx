"use client";

import { Ban, Plus, Search, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { ListGroup } from "@/components/ui/list";
import { StatusMessage } from "@/components/ui/status";
import { MAX_AVOID } from "@/lib/training/avoid";
import { filterExercises } from "@/lib/workouts/exerciseFilter";
import { caption, cardSection } from "../../styles";
import { setAvoidExercise } from "./actions";

export interface AvoidOption {
  slug: string;
  name: string;
  primaryMuscle: string;
  equipment: string;
  custom?: boolean;
}

const label = (s: string) => s.replace(/_/g, " ");
const MAX_RESULTS = 20;

/** Search and pick exercises to avoid, and take them off the list again. Each tap saves straight away. */
export function AvoidExercises({ options, initial }: { options: readonly AvoidOption[]; initial: readonly string[] }) {
  const [avoid, setAvoid] = useState<string[]>([...initial]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [, startTransition] = useTransition();

  const bySlug = useMemo(() => new Map(options.map((o) => [o.slug, o])), [options]);
  const avoidSet = useMemo(() => new Set(avoid), [avoid]);
  const results = useMemo(
    () => (q.trim() ? filterExercises(options, { query: q, exclude: avoidSet }).slice(0, MAX_RESULTS) : []),
    [options, q, avoidSet],
  );
  const nameOf = (slug: string) => bySlug.get(slug)?.name ?? "Exercise no longer available";

  const change = (slug: string, on: boolean) => {
    setBusy(slug);
    setMessage(null);
    startTransition(async () => {
      const r = await setAvoidExercise({ slug, avoid: on });
      setBusy(null);
      if (!r.ok) return setMessage({ tone: "error", text: r.error });
      setAvoid(r.avoid);
      setMessage({ tone: "success", text: on ? `${nameOf(slug)} added to your list.` : `${nameOf(slug)} removed from your list.` });
    });
  };

  const subtitle = (o: AvoidOption | undefined) => (o ? `${label(o.primaryMuscle)} · ${label(o.equipment)}${o.custom ? " · yours" : ""}` : null);

  return (
    <div className="grid gap-6">
      <section aria-labelledby="avoid-current" className="grid gap-2">
        <h2 id="avoid-current" className="type-overline px-1 text-muted-foreground">
          Avoiding ({avoid.length}/{MAX_AVOID})
        </h2>
        {avoid.length === 0 ? (
          <EmptyState icon={Ban}>No exercises on your list. Search below to add one.</EmptyState>
        ) : (
          <ListGroup aria-labelledby="avoid-current">
            {avoid.map((slug) => (
              <li key={slug} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] leading-5 font-medium">{nameOf(slug)}</span>
                  {subtitle(bySlug.get(slug)) && <span className="block truncate text-[13px] leading-[18px] text-muted-foreground capitalize">{subtitle(bySlug.get(slug))}</span>}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${nameOf(slug)} from your list`}
                  disabled={busy !== null}
                  onClick={() => change(slug, false)}
                >
                  <X aria-hidden />
                </Button>
              </li>
            ))}
          </ListGroup>
        )}
      </section>

      <div aria-live="polite" className="-my-3 empty:hidden">
        {message && <StatusMessage tone={message.tone}>{message.text}</StatusMessage>}
      </div>

      <section aria-labelledby="avoid-add" className={cardSection}>
        <h2 id="avoid-add" className="text-base font-semibold">
          Add an exercise
        </h2>
        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exercises" aria-label="Search exercises" className="pl-10" />
        </label>
        {q.trim() === "" ? (
          <p className={caption}>Type a name, muscle or equipment, for example &ldquo;overhead&rdquo; or &ldquo;knee&rdquo;.</p>
        ) : results.length === 0 ? (
          <p className={caption}>No exercises match.</p>
        ) : (
          <ul className="-mx-4 divide-y divide-border/70" aria-label="Search results">
            {results.map((o) => (
              <li key={o.slug} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] leading-5 font-medium">{o.name}</span>
                  <span className="block truncate text-[13px] leading-[18px] text-muted-foreground capitalize">{subtitle(o)}</span>
                </span>
                <Button type="button" variant="outline" aria-label={`Avoid ${o.name}`} disabled={busy !== null || avoid.length >= MAX_AVOID} onClick={() => change(o.slug, true)}>
                  <Plus aria-hidden /> Avoid
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p className={caption}>Your plan uses the list the next time it&apos;s built (for example after changing your schedule).</p>
      </section>
    </div>
  );
}
