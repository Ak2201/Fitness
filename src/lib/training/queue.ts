import { addDays, parseISODate } from "@/lib/nutrition";

/**
 * Lifting sessions run as a queue (Upper A → Lower A → Upper B → …) laid over the days the user can
 * train. Missing a day doesn't skip a session: the next session moves to the next available gym day
 * and everything after it shifts. Training on any day (planned or not) advances the queue.
 */

export interface QueueSession {
  id: string;
  name: string;
}

export interface CompletedWorkout {
  /** Program session this workout was started from (null for empty/off-plan workouts). */
  sessionId: string | null;
  performedOn: string;
}

export interface QueueInput {
  /** Lifting sessions in rotation order. */
  sessions: readonly QueueSession[];
  /** ISO weekdays the user can train (1 = Mon … 7 = Sun). */
  gymDays: readonly number[];
  /** First day of the program (YYYY-MM-DD). */
  programStart: string;
  today: string;
  /** Finished workouts since the program started. */
  completed: readonly CompletedWorkout[];
  /** A workout in progress right now. */
  open?: { sessionId: string | null } | null;
  horizonDays: number;
}

export interface UpcomingDay {
  date: string;
  dayOfWeek: number;
  isToday: boolean;
  session: QueueSession | null;
  /** The date this session was originally planned for, when it has been pushed later. */
  movedFrom: string | null;
  inProgress: boolean;
}

export function isoWeekdayOf(date: string): number {
  const d = parseISODate(date).getUTCDay();
  return d === 0 ? 7 : d;
}

/** The original plan: the first `count` gym days from the program start. */
function baselineSlots(programStart: string, gymDays: ReadonlySet<number>, count: number): string[] {
  const out: string[] = [];
  if (gymDays.size === 0) return out;
  for (let d = programStart; out.length < count; d = addDays(d, 1)) {
    if (gymDays.has(isoWeekdayOf(d))) out.push(d);
  }
  return out;
}

function programCompletions(input: QueueInput) {
  const ids = new Set(input.sessions.map((s) => s.id));
  return input.completed
    .filter((c) => c.sessionId !== null && ids.has(c.sessionId) && c.performedOn >= input.programStart)
    .sort((a, b) => (a.performedOn < b.performedOn ? -1 : a.performedOn > b.performedOn ? 1 : 0));
}

/** How many planned sessions are overdue compared with the original plan (0 when on track or ahead). */
export function sessionsBehind(input: QueueInput): number {
  const gym = new Set(input.gymDays);
  if (input.sessions.length === 0 || gym.size === 0 || input.today <= input.programStart) return 0;
  let due = 0;
  for (let d = input.programStart; d < input.today; d = addDays(d, 1)) if (gym.has(isoWeekdayOf(d))) due++;
  return Math.max(0, due - programCompletions(input).length);
}

export function planUpcoming(input: QueueInput): UpcomingDay[] {
  const gym = new Set(input.gymDays);
  const n = input.sessions.length;
  const done = programCompletions(input);
  const indexOf = (id: string | null | undefined) => input.sessions.findIndex((s) => s.id === id);

  let count = done.length;
  let next = done.length ? (indexOf(done[done.length - 1].sessionId) + 1) % n : 0;
  const trainedToday = input.completed.some((c) => c.performedOn === input.today);
  const openIdx = indexOf(input.open?.sessionId);

  const days: UpcomingDay[] = [];
  const slots = baselineSlots(input.programStart, gym, n === 0 ? 0 : count + input.horizonDays + 1);

  for (let i = 0; i < input.horizonDays; i++) {
    const date = addDays(input.today, i);
    const day: UpcomingDay = { date, dayOfWeek: isoWeekdayOf(date), isToday: i === 0, session: null, movedFrom: null, inProgress: false };

    if (i === 0 && openIdx !== -1) {
      day.session = input.sessions[openIdx];
      day.inProgress = true;
      day.movedFrom = slots[count] && slots[count] < date ? slots[count] : null;
      count++;
      next = (openIdx + 1) % n;
    } else if (n > 0 && gym.has(day.dayOfWeek) && !(i === 0 && (trainedToday || input.open))) {
      day.session = input.sessions[next];
      day.movedFrom = slots[count] && slots[count] < date ? slots[count] : null;
      count++;
      next = (next + 1) % n;
    }
    days.push(day);
  }
  return days;
}
