/**
 * Push message text. Push messages pass through Apple's/Google's servers and show on the lock
 * screen, so they never include health data: no weights, calories, food or workout details.
 */
export const REMINDER_KINDS = ["breakfast", "lunch", "dinner", "weigh_in", "gym"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag: string;
}

const TEXT: Record<ReminderKind | "test", { title: string; body: string; url: string }> = {
  breakfast: { title: "Breakfast", body: "Log what you had for breakfast.", url: "/food/add?meal=breakfast" },
  lunch: { title: "Lunch", body: "Log what you had for lunch.", url: "/food/add?meal=lunch" },
  dinner: { title: "Dinner", body: "Log what you had for dinner.", url: "/food/add?meal=dinner" },
  weigh_in: { title: "Weigh-in", body: "Step on the scale and log your weight.", url: "/progress" },
  gym: { title: "Gym day", body: "Your next session is ready.", url: "/workout" },
  test: { title: "Reminders are on", body: "This is how reminders will look on this phone.", url: "/more/reminders" },
};

export function reminderMessage(kind: ReminderKind | "test"): PushMessage {
  return { ...TEXT[kind], tag: `reminder-${kind}` };
}
