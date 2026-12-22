import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

// Load the real public/sw.js in a sandbox (no event listeners are attached without addEventListener).
const sandbox: { self: Record<string, unknown>; URL: typeof URL } = { self: {}, URL };
runInNewContext(readFileSync("public/sw.js", "utf8"), sandbox);
const { strategyFor, keepsOfflineCopy, pushNotification, appInFront, mustShowEveryPush, VERSION } = sandbox.self.__fitplanSw as {
  strategyFor: (r: unknown, origin: string) => string;
  keepsOfflineCopy: (path: string) => boolean;
  pushNotification: (data: unknown) => { title: string; onlyWhenAway: boolean; options: Record<string, unknown> };
  appInFront: (windows: unknown[]) => boolean;
  mustShowEveryPush: (ua: unknown) => boolean;
  VERSION: string;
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

describe("push notifications", () => {
  it("reminders always show and open their page", () => {
    const n = pushNotification({ title: "Lunch", body: "Log what you had for lunch.", url: "/food/add?meal=lunch", tag: "reminder-lunch" });
    expect(n.onlyWhenAway).toBe(false);
    expect(n.title).toBe("Lunch");
    expect(n.options).toMatchObject({ body: "Log what you had for lunch.", tag: "reminder-lunch", renotify: false, data: { url: "/food/add?meal=lunch" } });
  });

  it("the rest alert replaces the last one, buzzes again and is skipped while the app is in front", () => {
    const n = pushNotification({ title: "Rest is over", body: "Time for your next set.", url: "/workout", tag: "rest-over", renotify: true, onlyWhenAway: true });
    expect(n.onlyWhenAway).toBe(true);
    expect(n.options).toMatchObject({ tag: "rest-over", renotify: true, data: { url: "/workout" } });
  });

  it("never renotifies without a tag and falls back on bad payloads", () => {
    expect(pushNotification({ renotify: true }).options.renotify).toBe(false);
    const n = pushNotification(null);
    expect(n.title).toBe("FitPlan");
    expect(n.options).toMatchObject({ body: "", data: { url: "/dashboard" } });
    expect(pushNotification({ url: "//evil.example/x" }).options.data).toEqual({ url: "/dashboard" });
    expect(pushNotification({ url: "https://evil.example" }).options.data).toEqual({ url: "/dashboard" });
  });

  it("the app counts as in front only when a window is visible and focused", () => {
    expect(appInFront([{ focused: true, visibilityState: "visible" }])).toBe(true);
    expect(appInFront([{ focused: false, visibilityState: "visible" }, { focused: false, visibilityState: "hidden" }])).toBe(false);
    expect(appInFront([{ focused: true, visibilityState: "hidden" }])).toBe(false);
    expect(appInFront([])).toBe(false);
  });

  it("Safari must show every push; Chrome-based browsers needn't while the app is in front", () => {
    expect(mustShowEveryPush("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe(true);
    expect(mustShowEveryPush("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15")).toBe(true);
    expect(mustShowEveryPush("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")).toBe(false);
    expect(mustShowEveryPush(undefined)).toBe(false);
  });

  it("the worker version was bumped for the new push rules", () => {
    expect(VERSION).toBe("v4");
  });
});
