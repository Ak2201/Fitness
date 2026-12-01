import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

// Load the real public/sw.js in a sandbox (no event listeners are attached without addEventListener).
const sandbox: { self: Record<string, unknown>; URL: typeof URL } = { self: {}, URL };
runInNewContext(readFileSync("public/sw.js", "utf8"), sandbox);
const { strategyFor, keepsOfflineCopy } = sandbox.self.__fitplanSw as {
  strategyFor: (r: unknown, origin: string) => string;
  keepsOfflineCopy: (path: string) => boolean;
};

const ORIGIN = "https://fitplan.example";
const req = (path: string, opts: { method?: string; mode?: string; headers?: Record<string, string>; origin?: string } = {}) => ({
  url: `${opts.origin ?? ORIGIN}${path}`,
  method: opts.method ?? "GET",
  mode: opts.mode ?? "cors",
  headers: new Headers(opts.headers ?? {}),
});

describe("service worker caching rules", () => {
  it("build files and icons: cache first", () => {
    expect(strategyFor(req("/_next/static/chunks/app-123.js"), ORIGIN)).toBe("static");
    expect(strategyFor(req("/icons/icon-192.png"), ORIGIN)).toBe("static");
    expect(strategyFor(req("/offline.html"), ORIGIN)).toBe("static");
    expect(strategyFor(req("/vendor/zxing_reader.wasm"), ORIGIN)).toBe("static");
  });

  it("pages and page data: network first with a saved fallback", () => {
    expect(strategyFor(req("/workout/log/abc", { mode: "navigate" }), ORIGIN)).toBe("page");
    expect(strategyFor(req("/workout?_rsc=x1y2"), ORIGIN)).toBe("page");
    expect(strategyFor(req("/dashboard", { headers: { RSC: "1" } }), ORIGIN)).toBe("page");
  });

  it("never caches writes, server actions, APIs, auth or sign-in pages", () => {
    expect(strategyFor(req("/workout/log/abc", { method: "POST", mode: "navigate" }), ORIGIN)).toBe("none");
    expect(strategyFor(req("/workout/log/abc", { headers: { "Next-Action": "abc123" } }), ORIGIN)).toBe("none");
    expect(strategyFor(req("/api/foods/search?q=egg"), ORIGIN)).toBe("none");
    expect(strategyFor(req("/auth/confirm?token_hash=x", { mode: "navigate" }), ORIGIN)).toBe("none");
    expect(strategyFor(req("/login", { mode: "navigate" }), ORIGIN)).toBe("none");
    expect(strategyFor(req("/signup", { mode: "navigate" }), ORIGIN)).toBe("none");
    expect(strategyFor(req("/sw.js"), ORIGIN)).toBe("none");
  });

  it("never touches other sites (Supabase, food APIs)", () => {
    expect(strategyFor(req("/rest/v1/workout_sets", { origin: "https://abc.supabase.co" }), ORIGIN)).toBe("none");
  });

  it("ignores plain same-origin fetches that aren't pages", () => {
    expect(strategyFor(req("/_next/image?url=x"), ORIGIN)).toBe("none");
    expect(strategyFor(req("/favicon.ico"), ORIGIN)).toBe("none");
  });
});

describe("full offline copies", () => {
  it("only for Today, Workout, an open workout and Food", () => {
    expect(keepsOfflineCopy("/dashboard")).toBe(true);
    expect(keepsOfflineCopy("/workout")).toBe(true);
    expect(keepsOfflineCopy("/workout/log/22222222-2222-4222-8222-222222222222")).toBe(true);
    expect(keepsOfflineCopy("/food")).toBe(true);
    expect(keepsOfflineCopy("/workout/log/not-an-id")).toBe(false);
    expect(keepsOfflineCopy("/login")).toBe(false);
    expect(keepsOfflineCopy("/coach")).toBe(false);
    expect(keepsOfflineCopy("/api/foods")).toBe(false);
  });
});
