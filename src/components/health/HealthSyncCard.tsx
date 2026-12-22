"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { RefreshCw, Watch } from "lucide-react";
import { DisclosureSummary } from "@/components/progress/Disclosure";
import { Button } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { Input } from "@/components/ui/input";
import { formatCount } from "@/lib/activity/format";
import { cleanShortcutName, isIOS, parsePrefs, syncedAgo } from "@/lib/health/autoSync";
import { prefsSnapshot, runSyncShortcut, subscribePrefs, writePrefs } from "./syncStore";

const noSubscribe = () => () => {};
const minuteNow = () => Math.floor(Date.now() / 60000) * 60000;

export interface HealthSyncStatus {
  /** When Apple Health data last arrived (any day), ISO. */
  lastSyncedAt: string | null;
  today: { activeKcal: number; steps: number | null } | null;
  workoutsToday: number;
}

/** Apple Watch / Health sync status, "Sync now", and this iPhone's "sync when I open the app" setting. */
export function HealthSyncCard({ status }: { status: HealthSyncStatus }) {
  const raw = useSyncExternalStore(subscribePrefs, prefsSnapshot, () => null);
  const prefs = useMemo(() => parsePrefs(raw), [raw]);
  const now = useSyncExternalStore(noSubscribe, minuteNow, () => null);
  const ios = useSyncExternalStore(
    noSubscribe,
    () => isIOS(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    () => true,
  );
  const ago = now === null ? null : syncedAgo(status.lastSyncedAt, now);

  return (
    <section aria-labelledby="health-sync" className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 text-sm shadow-card">
      <div className="flex items-center gap-3">
        <IconTile size="lg">
          <Watch />
        </IconTile>
        <div className="min-w-0 flex-1">
          <h2 id="health-sync" className="text-base font-semibold">
            Apple Watch &amp; Health sync
          </h2>
          <p className="flex items-center gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
            {status.lastSyncedAt && <span aria-hidden className="size-2 shrink-0 rounded-full bg-success" />}
            {status.lastSyncedAt ? `Last synced ${ago ?? "recently"}` : "Not synced yet"}
          </p>
        </div>
      </div>

      {status.today && (
        <p className="rounded-xl bg-surface-2 px-3 py-2.5 text-sm tabular-nums [&_b]:font-semibold">
          Today: <b>{formatCount(status.today.activeKcal)}</b> kcal active
          {status.today.steps !== null && (
            <>
              {" · "}
              <b>{formatCount(status.today.steps)}</b> steps
            </>
          )}
          {status.workoutsToday > 0 && (
            <>
              {" · "}
              <b>{status.workoutsToday}</b> {status.workoutsToday === 1 ? "workout" : "workouts"}
            </>
          )}
        </p>
      )}

      {ios ? (
        <>
          <Button type="button" variant="tonal" onClick={() => runSyncShortcut()}>
            <RefreshCw aria-hidden /> Sync now
          </Button>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 shrink-0 rounded-[6px] accent-(--brand)" checked={prefs.auto} onChange={(e) => writePrefs({ ...prefs, auto: e.target.checked })} />
            <span className="min-w-0">Sync when I open the app (this iPhone, at most every 3 hours)</span>
          </label>
          <details className="group">
            <DisclosureSummary>Shortcut name</DisclosureSummary>
            <Input
              aria-label="Shortcut name"
              defaultValue={prefs.shortcutName}
              maxLength={60}
              onBlur={(e) => writePrefs({ ...prefs, shortcutName: cleanShortcutName(e.target.value) || prefs.shortcutName })}
              className="mt-1"
            />
          </details>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Syncing runs on your iPhone, using the FitPlan Sync shortcut.</p>
      )}
      <Link href="/more/shortcuts#health-sync" className="inline-flex min-h-11 w-fit items-center text-sm font-medium text-brand-text underline-offset-4 hover:underline">
        Set up the shortcut and automatic syncing
      </Link>
    </section>
  );
}
