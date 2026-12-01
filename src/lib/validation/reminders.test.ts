import { describe, expect, it } from "vitest";
import { dispatchBodySchema, reminderSettingsSchema, subscriptionSchema } from "./reminders";

const sub = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
  keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" },
};

describe("reminderSettingsSchema", () => {
  it("accepts times between 04:00 and 23:00 and an empty value for off", () => {
    const r = reminderSettingsSchema.parse({ timezone: "Asia/Kolkata", breakfast: "08:30", lunch: "", dinner: "20:00", weighIn: "07:00", gym: "" });
    expect(r).toEqual({ timezone: "Asia/Kolkata", breakfast: "08:30", lunch: null, dinner: "20:00", weighIn: "07:00", gym: null });
  });
  it("rejects late times, bad formats and unknown time zones", () => {
    expect(reminderSettingsSchema.safeParse({ timezone: "UTC", dinner: "23:30" }).success).toBe(false);
    expect(reminderSettingsSchema.safeParse({ timezone: "UTC", dinner: "8pm" }).success).toBe(false);
    expect(reminderSettingsSchema.safeParse({ timezone: "Mars/Olympus" }).success).toBe(false);
  });
});

describe("subscriptionSchema", () => {
  it("accepts a browser push subscription and requires https", () => {
    expect(subscriptionSchema.safeParse(sub).success).toBe(true);
    expect(subscriptionSchema.safeParse({ ...sub, endpoint: "http://insecure.example/x" }).success).toBe(false);
    expect(subscriptionSchema.safeParse({ ...sub, keys: { p256dh: "short", auth: "x" } }).success).toBe(false);
  });
});

describe("dispatchBodySchema", () => {
  it("validates what the database job sends", () => {
    const ok = { reminders: [{ kind: "lunch", endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth }] };
    expect(dispatchBodySchema.safeParse(ok).success).toBe(true);
    expect(dispatchBodySchema.safeParse({ reminders: [{ ...ok.reminders[0], kind: "snack" }] }).success).toBe(false);
    expect(dispatchBodySchema.safeParse({ reminders: Array(1001).fill(ok.reminders[0]) }).success).toBe(false);
  });
});
