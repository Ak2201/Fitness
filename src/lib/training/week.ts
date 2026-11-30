import type { CardioPlan, CardioSession } from "./cardio";

export interface WeekSessionInput {
  id: string;
  day_of_week: number;
  name: string;
  kind: string;
  exerciseCount: number;
  minutes: number;
}

export interface WeekDay {
  dayOfWeek: number;
  session: WeekSessionInput | null;
  cardio: CardioSession[];
}

/** Seven entries (Mon–Sun) combining lifting sessions and cardio for the week view. */
export function toWeekDays(sessions: readonly WeekSessionInput[], cardio: CardioPlan | null): WeekDay[] {
  return [1, 2, 3, 4, 5, 6, 7].map((d) => ({
    dayOfWeek: d,
    session: sessions.find((s) => s.day_of_week === d) ?? null,
    cardio: cardio?.sessions.filter((c) => c.dayOfWeek === d) ?? [],
  }));
}
