import { describe, expect, it } from "vitest";
import { REST_ALERT_MAX_SECONDS, restAlertRow, restAlertSeconds } from "./schedule";

describe("restAlertSeconds", () => {
  const now = 1_000_000;
  it("rounds the time left up to whole seconds", () => {
    expect(restAlertSeconds(now + 90_000, now)).toBe(90);
    expect(restAlertSeconds(now + 89_100, now)).toBe(90);
    expect(restAlertSeconds(now + 1_000, now)).toBe(1);
  });
  it("is null when rest is over or nearly over", () => {
    expect(restAlertSeconds(now, now)).toBeNull();
    expect(restAlertSeconds(now + 999, now)).toBeNull();
    expect(restAlertSeconds(now - 5_000, now)).toBeNull();
  });
  it("is null past the database's 15-minute limit or for a broken time", () => {
    expect(restAlertSeconds(now + REST_ALERT_MAX_SECONDS * 1000, now)).toBe(900);
    expect(restAlertSeconds(now + REST_ALERT_MAX_SECONDS * 1000 + 1, now)).toBeNull();
    expect(restAlertSeconds(Number.NaN, now)).toBeNull();
  });
});

describe("restAlertRow", () => {
  it("sets created_at and due_at from one server clock reading", () => {
    const now = new Date("2026-12-22T10:00:00.000Z");
    expect(restAlertRow("u1", 90, now)).toEqual({
      user_id: "u1",
      created_at: "2026-12-22T10:00:00.000Z",
      due_at: "2026-12-22T10:01:30.000Z",
      endpoint: null,
    });
  });
  it("carries the device's push endpoint (null = every device), so a later upsert from another device moves it", () => {
    const now = new Date("2026-12-22T10:00:00.000Z");
    expect(restAlertRow("u1", 90, now, "https://push.example/phone").endpoint).toBe("https://push.example/phone");
    expect(restAlertRow("u1", 90, now, null).endpoint).toBeNull();
  });
  it("refuses lengths the database would reject", () => {
    expect(() => restAlertRow("u1", 0, new Date())).toThrow();
    expect(() => restAlertRow("u1", 901, new Date())).toThrow();
    expect(() => restAlertRow("u1", 1.5, new Date())).toThrow();
  });
});
