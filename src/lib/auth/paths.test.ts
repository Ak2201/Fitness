import { describe, expect, it } from "vitest";
import { isAuthPage, isProtectedPath, safeNextPath } from "./paths";

describe("isProtectedPath", () => {
  it.each(["/dashboard", "/onboarding", "/plan/abc", "/dashboard/x", "/food", "/workout", "/progress", "/more", "/activity", "/activity/import", "/coach"])("%s is protected", (p) => {
    expect(isProtectedPath(p)).toBe(true);
  });
  it.each(["/", "/login", "/signup", "/auth/confirm", "/dashboards", "/planner"])("%s is public", (p) => {
    expect(isProtectedPath(p)).toBe(false);
  });
});

describe("isAuthPage", () => {
  it("matches login and signup only", () => {
    expect(isAuthPage("/login")).toBe(true);
    expect(isAuthPage("/signup")).toBe(true);
    expect(isAuthPage("/loginx")).toBe(false);
    expect(isAuthPage("/dashboard")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps same-site relative paths", () => {
    expect(safeNextPath("/onboarding")).toBe("/onboarding");
    expect(safeNextPath("/plan/123?x=1")).toBe("/plan/123?x=1");
  });
  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "dashboard",
    "/ok\nSet-Cookie:x",
    "",
    null,
    undefined,
  ])("rejects %s", (n) => {
    expect(safeNextPath(n)).toBe("/dashboard");
  });
});
