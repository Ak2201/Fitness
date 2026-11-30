import { parseISODate } from "@/lib/nutrition";

/** Week 1 is the week the program started (counting 7-day blocks from its start date). */
export function programWeekNumber(programStart: string, today: string): number {
  const days = Math.floor((parseISODate(today).getTime() - parseISODate(programStart).getTime()) / 86_400_000);
  return Math.max(1, Math.floor(days / 7) + 1);
}
