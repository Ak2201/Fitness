import { describe, expect, it } from "vitest";
import { REMINDER_KINDS, reminderMessage } from "./messages";

describe("reminderMessage", () => {
  it("has a short message and a target page for every kind", () => {
    for (const k of REMINDER_KINDS) {
      const m = reminderMessage(k);
      expect(m.title.length).toBeGreaterThan(0);
      expect(m.body.length).toBeLessThan(80);
      expect(m.url.startsWith("/")).toBe(true);
      expect(m.tag).toBe(`reminder-${k}`);
    }
  });
  it("never contains numbers (no weights, calories or other health data)", () => {
    for (const k of REMINDER_KINDS) expect(JSON.stringify(reminderMessage(k))).not.toMatch(/\d/);
  });
  it("meals open the Food page on that meal", () => {
    expect(reminderMessage("lunch").url).toBe("/food/add?meal=lunch");
    expect(reminderMessage("gym").url).toBe("/workout");
  });
});
