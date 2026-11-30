import type { AdjustmentDecision } from "./decide";

const kg = (n: number | null) => (n === null ? "–" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)} kg/week`);

/** Plain explanation used when AI is off or unavailable (and as the AI's factual basis). */
export function explainInCode(d: AdjustmentDecision, currentTarget: number): string {
  const trend = `Your 4-week weight trend is ${kg(d.observedKgPerWeek)}; your plan aims for ${kg(d.plannedKgPerWeek)}.`;
  switch (d.reason) {
    case "not_enough_data":
      return "Not enough data yet. Weigh in on most days for two weeks on this plan and the app will check your progress.";
    case "on_track":
      return `${trend} You're on track, so no change this week.`;
    case "intake_above_target":
      return `${trend} Your logged intake has been well above your target, so the target stays the same. Getting closer to it should get things moving.`;
    case "intake_below_target":
      return `${trend} Your logged intake has been well below your target, so the target stays the same. Eating closer to it should help.`;
    case "at_safe_minimum":
      return `${trend} Your target is already near the safe minimum, so the app won't lower it. More daily activity is the safer lever.`;
    default: {
      const dir = d.deltaKcal > 0 ? "raise" : "lower";
      return `${trend} The app suggests you ${dir} your daily target by ${Math.abs(d.deltaKcal)} kcal (${currentTarget.toLocaleString("en-US")} → ${d.newTarget.toLocaleString("en-US")}).`;
    }
  }
}
