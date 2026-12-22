import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRestAlertSync } from "./sync";

function setup() {
  let now = 1_000_000;
  const calls: (number | null)[] = [];
  const resolvers: ((ok: boolean) => void)[] = [];
  const send = vi.fn((seconds: number | null) => {
    calls.push(seconds);
    return new Promise<boolean>((r) => resolvers.push(r));
  });
  const sync = createRestAlertSync({ send, now: () => now, debounceMs: 300 });
  return {
    sync,
    calls,
    send,
    advance: async (ms: number) => {
      now += ms;
      await vi.advanceTimersByTimeAsync(ms);
    },
    finish: async (ok = true) => {
      resolvers.shift()?.(ok);
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createRestAlertSync", () => {
  it("schedules the time left after a short pause", async () => {
    const t = setup();
    t.sync.set(1_000_000 + 90_000);
    expect(t.calls).toEqual([]);
    await t.advance(300);
    expect(t.calls).toEqual([90 - 0]); // 89.7 s left, rounded up
  });

  it("sends only the last of several quick changes (±15 taps)", async () => {
    const t = setup();
    t.sync.set(1_090_000);
    await t.advance(100);
    t.sync.set(1_105_000);
    await t.advance(100);
    t.sync.set(1_120_000);
    await t.advance(300);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0]).toBe(120 - 0);
  });

  it("keeps one request in flight and sends the latest wish after it", async () => {
    const t = setup();
    t.sync.set(1_090_000);
    await t.advance(300);
    t.sync.set(null); // skipped while the first request is still on its way
    await t.advance(300);
    expect(t.calls).toHaveLength(1);
    await t.finish();
    expect(t.calls).toEqual([90, null]);
  });

  it("does nothing when nothing is scheduled and nothing is wanted", async () => {
    const t = setup();
    t.sync.set(null);
    await t.advance(500);
    expect(t.send).not.toHaveBeenCalled();
  });

  it("doesn't resend the same rest (remounting the screen)", async () => {
    const t = setup();
    t.sync.set(1_090_000);
    await t.advance(300);
    await t.finish();
    t.sync.set(1_090_000);
    await t.advance(300);
    expect(t.calls).toHaveLength(1);
  });

  it("cancels when the rest is too long for an alert", async () => {
    const t = setup();
    t.sync.set(1_090_000);
    await t.advance(300);
    await t.finish();
    t.sync.set(1_000_000 + 20 * 60_000);
    await t.advance(300);
    expect(t.calls).toEqual([90, null]);
  });

  it("after a failed request, the next change is sent even if it matches", async () => {
    const t = setup();
    t.sync.set(1_090_000);
    await t.advance(300);
    await t.finish(false);
    t.sync.set(null);
    await t.advance(300);
    expect(t.calls).toEqual([90, null]);
  });
});
