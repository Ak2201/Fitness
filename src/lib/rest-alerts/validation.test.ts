import { describe, expect, it } from "vitest";
import { restAlertDispatchSchema, restAlertScheduleSchema } from "./validation";

const alert = {
  endpoint: "https://push.example/ok",
  p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "tBHItJI5svbpez7KI4CCXg",
};

describe("restAlertScheduleSchema", () => {
  it("accepts 1 to 900 whole seconds", () => {
    expect(restAlertScheduleSchema.safeParse({ seconds: 1 }).success).toBe(true);
    expect(restAlertScheduleSchema.safeParse({ seconds: 900 }).success).toBe(true);
    for (const seconds of [0, 901, 1.5, "90", null]) expect(restAlertScheduleSchema.safeParse({ seconds }).success).toBe(false);
  });
  it("takes no other fields (no exercise names or weights)", () => {
    expect(restAlertScheduleSchema.safeParse({ seconds: 90, next: "Bench" }).success).toBe(false);
  });
  it("optionally takes this device's push endpoint: https, at most 1000 characters", () => {
    expect(restAlertScheduleSchema.safeParse({ seconds: 90, endpoint: "https://push.example/abc" }).success).toBe(true);
    expect(restAlertScheduleSchema.safeParse({ seconds: 90, endpoint: "https://push.example/" + "a".repeat(979) }).success).toBe(true);
    for (const endpoint of ["http://push.example/abc", "not a url", "https://push.example/" + "a".repeat(980), "", 5, null])
      expect(restAlertScheduleSchema.safeParse({ seconds: 90, endpoint }).success).toBe(false);
  });
});

describe("restAlertDispatchSchema", () => {
  it("accepts up to 500 alerts with https endpoints", () => {
    expect(restAlertDispatchSchema.safeParse({ alerts: [alert] }).success).toBe(true);
    expect(restAlertDispatchSchema.safeParse({ alerts: [] }).success).toBe(true);
    expect(restAlertDispatchSchema.safeParse({ alerts: Array(500).fill(alert) }).success).toBe(true);
    expect(restAlertDispatchSchema.safeParse({ alerts: Array(501).fill(alert) }).success).toBe(false);
  });
  it("rejects bad endpoints and keys", () => {
    expect(restAlertDispatchSchema.safeParse({ alerts: [{ ...alert, endpoint: "http://push.example/x" }] }).success).toBe(false);
    expect(restAlertDispatchSchema.safeParse({ alerts: [{ ...alert, auth: "!" }] }).success).toBe(false);
    expect(restAlertDispatchSchema.safeParse({ reminders: [alert] }).success).toBe(false);
  });
});
