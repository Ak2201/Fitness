import { describe, expect, it } from "vitest";
import { formatRest, sessionMinutes } from "./format";

describe("formatRest", () => {
  it.each([
    [45, "45s"],
    [60, "1 min"],
    [75, "1:15"],
    [150, "2:30"],
    [180, "3 min"],
  ])("%i -> %s", (s, label) => expect(formatRest(s)).toBe(label));
});

describe("sessionMinutes", () => {
  it("estimates from DB rows", () => {
    expect(sessionMinutes([{ sets: 3, rest_seconds: 120 }])).toBe(16);
  });
});
