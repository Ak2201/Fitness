import { addDays } from "@/lib/nutrition";
import { dateInZone } from "@/lib/time/zone";

/**
 * Intermittent fasting: pure maths for a fast (elapsed, remaining, stage), streaks and safety flags.
 * Everything is derived from fasting_logs rows (start, end, goal); nothing here is stored.
 */

const HOUR_MS = 3_600_000;

/** Shortest and longest goal the database accepts (fasting_logs.goal_hours). */
export const MIN_GOAL_HOURS = 1;
export const MAX_GOAL_HOURS = 168;
/** How far back "I started earlier" may go. */
export const MAX_BACKDATE_HOURS = 48;
/** Longest fast the database stores (ended_at ≤ started_at + 7 days). */
export const MAX_FAST_HOURS = 168;

export const FASTING_PRESETS = [
  { label: "14:10", hours: 14, hint: "A gentle start" },
  { label: "16:8", hours: 16, hint: "The most common" },
  { label: "18:6", hours: 18, hint: "A bit longer" },
  { label: "20:4", hours: 20, hint: "For experienced fasters" },
] as const;

export type Fast = { startedAt: string; endedAt: string | null; goalHours: number };

export type FastStatus = {
  elapsedMs: number;
  /** Time left to the goal (0 once reached). */
  remainingMs: number;
  /** Time past the goal (0 before it). */
  overMs: number;
  /** elapsed / goal, not capped (1.25 = 25% past the goal). */
  progress: number;
  /** progress capped at 1, for drawing a ring. */
  ringProgress: number;
  reachedGoal: boolean;
  running: boolean;
  /** When the goal is (or was) reached. */
  endsAt: string;
};

/** A fast at `now`: a running one counts to now, a finished one to its end. */
export function fastStatus(fast: Fast, now: Date): FastStatus {
  const startMs = Date.parse(fast.startedAt);
  const endMs = fast.endedAt ? Date.parse(fast.endedAt) : now.getTime();
  const goalMs = fast.goalHours * HOUR_MS;
  const elapsedMs = Math.max(0, endMs - startMs);
  const progress = goalMs > 0 ? elapsedMs / goalMs : 0;
  return {
    elapsedMs,
    remainingMs: Math.max(0, goalMs - elapsedMs),
    overMs: Math.max(0, elapsedMs - goalMs),
    progress,
    ringProgress: Math.min(1, progress),
    reachedGoal: elapsedMs >= goalMs,
    running: fast.endedAt === null,
    endsAt: new Date(startMs + goalMs).toISOString(),
  };
}

export type FastPhase = { key: "digesting" | "settling" | "fat_burning" | "deep"; label: string; description: string; fromHours: number };

/** Rough stages of a fast. Kept modest: bodies differ and these are general patterns, not measurements. */
export const FAST_PHASES: readonly FastPhase[] = [
  { key: "digesting", label: "Digesting", fromHours: 0, description: "Your body is still using your last meal." },
  { key: "settling", label: "Settling", fromHours: 4, description: "Blood sugar is levelling off. Water helps if you feel peckish." },
  { key: "fat_burning", label: "Fat-burning zone starting", fromHours: 12, description: "Many people start to use more stored fat around now." },
  { key: "deep", label: "Deep fast", fromHours: 16, description: "You're well into your fast. Listen to your body and stop if you feel unwell." },
];

export function phaseFor(elapsedHours: number): FastPhase {
  let phase = FAST_PHASES[0];
  for (const p of FAST_PHASES) if (elapsedHours >= p.fromHours) phase = p;
  return phase;
}

/** A finished fast that lasted at least its goal. */
export function isCompleted(fast: Fast): boolean {
  if (!fast.endedAt) return false;
  return Date.parse(fast.endedAt) - Date.parse(fast.startedAt) >= fast.goalHours * HOUR_MS;
}

/**
 * Days in a row (in the user's zone) on which a completed fast ended. Today counts if it has one;
 * if not, the streak is still alive from yesterday.
 */
export function fastingStreak(fasts: readonly Fast[], timeZone: string | undefined, today: string): number {
  const days = new Set(fasts.filter(isCompleted).map((f) => dateInZone(new Date(f.endedAt!), timeZone)));
  let day = days.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export function summarizeFasts(fasts: readonly Fast[]): { finished: number; completed: number; longestMs: number } {
  const finished = fasts.filter((f) => f.endedAt !== null);
  return {
    finished: finished.length,
    completed: finished.filter(isCompleted).length,
    longestMs: finished.reduce((m, f) => Math.max(m, Date.parse(f.endedAt!) - Date.parse(f.startedAt)), 0),
  };
}

export type FastingFlag = { level: "warning" | "danger"; message: string };

/** Safety notes for a goal. They are shown next to the goal; they never block or change it. */
export function fastingFlags({ goalHours, ageYears }: { goalHours: number; ageYears: number | null }): FastingFlag[] {
  const flags: FastingFlag[] = [];
  if (ageYears !== null && ageYears < 18) flags.push({ level: "danger", message: "Fasting isn't recommended under 18." });
  if (goalHours > 72) flags.push({ level: "danger", message: "Very long fast (over 3 days). Only do this with a doctor looking after you." });
  else if (goalHours > 24) flags.push({ level: "warning", message: "Long fast: talk to a doctor first." });
  return flags;
}

/** Shown on the fasting page with the disclaimer. */
export const FASTING_INFO =
  "Fasting isn't right for everyone. If you have diabetes, take medicines that lower blood sugar, are pregnant or breastfeeding, or have had an eating disorder, talk to a doctor before fasting. Stop if you feel dizzy, faint or unwell.";

const pad = (n: number) => String(n).padStart(2, "0");

/** "16:05:09" (hours can go past 24). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

/** "16 h 30 min", "16 h", "45 min". */
export function formatHours(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** "16:8" for a preset goal, else "15.5 h". */
export function goalLabel(goalHours: number): string {
  const preset = FASTING_PRESETS.find((p) => p.hours === goalHours);
  return preset ? preset.label : `${Number(goalHours.toFixed(1))} h`;
}
