"use client";

import Link from "next/link";
import { useMemo, useSyncExternalStore } from "react";
import { RefreshCw, Watch } from "lucide-react";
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
    <section aria-labelledby="health-sync" className="grid gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <Watch className="mt-0.5 size-5 shrink-0 text-rose-500" aria-hidden />
        <div className="flex-1">
          <h2 id="health-sync" className="font-semibold">
            Apple Watch &amp; Health sync
          </h2>
          <p className="text-sm text-muted-foreground">{status.lastSyncedAt ? `Last synced ${ago ?? "recently"}` : "Not synced yet"}</p>
        </div>
      </div>

      {status.today && (
        <p className="text-sm">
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
          <button
            type="button"
            onClick={() => runSyncShortcut()}
            className="flex h-11 items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-primary-foreground"
          >
            <RefreshCw className="size-4" aria-hidden /> Sync now
          </button>
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={prefs.auto}
              onChange={(e) => writePrefs({ ...prefs, auto: e.target.checked })}
            />
            Sync when I open the app (this iPhone, at most every 3 hours)
          </label>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Shortcut name</summary>
            <input
              aria-label="Shortcut name"
              defaultValue={prefs.shortcutName}
              maxLength={60}
              onBlur={(e) => writePrefs({ ...prefs, shortcutName: cleanShortcutName(e.target.value) || prefs.shortcutName })}
              className="mt-2 h-10 w-full rounded-lg border bg-background px-3"
            />
          </details>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Syncing runs on your iPhone, using the FitPlan Sync shortcut.</p>
      )}
      <Link href="/more/shortcuts#health-sync" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        Set up the shortcut and automatic syncing
      </Link>
    </section>
  );
}
