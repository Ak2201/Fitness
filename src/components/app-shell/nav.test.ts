import { describe, expect, it } from "vitest";
import { isActive, NAV_ITEMS } from "./nav";

const byLabel = (l: string) => NAV_ITEMS.find((i) => i.label === l)!;

describe("isActive", () => {
  it("matches the tab's own path and sub-paths", () => {
    expect(isActive(byLabel("Today"), "/dashboard")).toBe(true);
    expect(isActive(byLabel("Food"), "/food/2026-12-01")).toBe(true);
    expect(isActive(byLabel("Food"), "/foodie")).toBe(false);
  });
  it("highlights More on plan pages", () => {
    expect(isActive(byLabel("More"), "/plan/abc")).toBe(true);
  });
});
