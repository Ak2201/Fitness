"use client";

import { ChevronUp, Timer } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatRest } from "@/lib/training/format";
import { loadAnyRest, REST_EVENT, type StoredRest } from "@/lib/workouts/restStore";
import { formatElapsed } from "@/lib/workouts/viewModel";

interface Open {
  id: string;
  name: string;
  startedAt: number;
}

/**
 * The dock: an ink bar above the tab bar on every screen while a workout is open (not on the workout screen
 * itself): the workout's name, its running time and any rest countdown; tap to go back to it.
 * The open workout is looked up again after each navigation (RLS limits it to your own); without
 * signal the last known one stays shown.
 */
export function ActiveWorkoutBar() {
  const pathname = usePathname();
  const [open, setOpen] = useState<Open | null>(null);
  const [rest, setRest] = useState<(StoredRest & { workoutId: string }) | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const hidden = pathname.startsWith("/workout/log/") || pathname.includes("/edit");

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const { data, error } = await createClient().from("workout_logs").select("id, name, started_at").is("finished_at", null).maybeSingle();
        if (cancelled || error) return;
        setOpen(data ? { id: data.id, name: data.name, startedAt: Date.parse(data.started_at) } : null);
      } catch {
        // offline: keep what we had
      }
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const tick = () => {
      setNow(Date.now());
      setRest(loadAnyRest());
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    window.addEventListener(REST_EVENT, tick);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      window.removeEventListener(REST_EVENT, tick);
    };
  }, [open]);

  if (!open || hidden || now === null) return null;
  const restLeft = rest && rest.workoutId === open.id ? Math.ceil((rest.endsAt - now) / 1000) : null;

  return (
    // The dock (see "Bottom stack contract" in globals.css): <main> reserves its height while it is shown.
    <div data-dock className="fixed inset-x-3 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+0.5rem)] z-30 md:right-4 md:left-[15.75rem]">
      <Link
        href={`/workout/log/${open.id}`}
        className="animate-slide-up mx-auto flex h-14 max-w-3xl items-center gap-3 rounded-3xl bg-foreground px-4 text-background shadow-raised transition-transform duration-(--dur-fast) active:scale-[0.98]"
        aria-label={`Resume ${open.name} (workout in progress)`}
      >
        <span className="relative flex size-2.5 shrink-0" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex size-2.5 rounded-full bg-success" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{open.name}</span>
          <span className="block truncate text-xs text-background/70 tabular-nums">
            {formatElapsed((now - open.startedAt) / 1000)}
            {restLeft !== null && restLeft > 0 && (
              <>
                {" · "}
                <Timer className="inline size-3 align-[-2px]" aria-hidden /> rest {formatRest(restLeft)}
              </>
            )}
            {restLeft !== null && restLeft <= 0 && restLeft > -60 && " · rest done"}
          </span>
        </span>
        <span className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-brand px-3 text-sm font-semibold text-brand-foreground">
          Resume <ChevronUp className="size-4" aria-hidden />
        </span>
      </Link>
    </div>
  );
}
