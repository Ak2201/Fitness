// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveRest } from "@/lib/workouts/restStore";
import { sendRestAlert, useRestAlert } from "./RestTimerAlert";

const sync = { set: vi.fn() };
let subscribed = true;
const deps = { sync, hasSubscription: async () => subscribed };
type Props = { rest: { endsAt: number } | null; done: boolean; enabled: boolean };
const mount = (p: Props) => renderHook((q: Props) => useRestAlert(q.rest, q.done, q.enabled, deps), { initialProps: p });

beforeEach(() => {
  sync.set.mockReset();
  subscribed = true;
  localStorage.clear();
});
afterEach(cleanup);

describe("useRestAlert", () => {
  it("does nothing when the setting is off", async () => {
    const h = mount({ rest: { endsAt: 5_000 }, done: false, enabled: false });
    h.unmount();
    await Promise.resolve();
    expect(sync.set).not.toHaveBeenCalled();
  });

  it("schedules a running rest when this device can get pushes, and follows ±15 changes", async () => {
    const h = mount({ rest: { endsAt: 5_000 }, done: false, enabled: true });
    await waitFor(() => expect(sync.set).toHaveBeenLastCalledWith(5_000));
    h.rerender({ rest: { endsAt: 20_000 }, done: false, enabled: true });
    await waitFor(() => expect(sync.set).toHaveBeenLastCalledWith(20_000));
  });

  it("asks for no alert when this device has no push subscription", async () => {
    subscribed = false;
    mount({ rest: { endsAt: 5_000 }, done: false, enabled: true });
    await waitFor(() => expect(sync.set).toHaveBeenCalled());
    expect(sync.set).not.toHaveBeenCalledWith(5_000);
    expect(sync.set).toHaveBeenLastCalledWith(null);
  });

  it("skip clears it; leaving the workout screen clears it", async () => {
    const h = mount({ rest: { endsAt: 5_000 }, done: false, enabled: true });
    await waitFor(() => expect(sync.set).toHaveBeenLastCalledWith(5_000));
    h.rerender({ rest: null, done: false, enabled: true });
    expect(sync.set).toHaveBeenLastCalledWith(null);
    h.rerender({ rest: { endsAt: 9_000 }, done: false, enabled: true });
    await waitFor(() => expect(sync.set).toHaveBeenLastCalledWith(9_000));
    h.unmount();
    expect(sync.set).toHaveBeenLastCalledWith(null);
  });

  it("finishing or discarding (stored rest removed) clears it", async () => {
    saveRest("w1", { endsAt: 5_000, totalSeconds: 90 });
    mount({ rest: { endsAt: 5_000 }, done: false, enabled: true });
    await waitFor(() => expect(sync.set).toHaveBeenLastCalledWith(5_000));
    saveRest("w1", null);
    expect(sync.set).toHaveBeenLastCalledWith(null);
  });

  it("rest ending with the app on screen clears it (the app beeps); hidden, the alert is left to arrive", async () => {
    const h = mount({ rest: { endsAt: 5_000 }, done: false, enabled: true });
    await waitFor(() => expect(sync.set).toHaveBeenLastCalledWith(5_000));
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    h.rerender({ rest: { endsAt: 5_000 }, done: true, enabled: true });
    expect(sync.set).toHaveBeenLastCalledWith(5_000);
    visibility.mockReturnValue("visible");
    h.rerender({ rest: { endsAt: 6_000 }, done: true, enabled: true });
    expect(sync.set).toHaveBeenLastCalledWith(null);
    visibility.mockRestore();
  });
});

describe("sendRestAlert", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  const withSubscription = (endpoint: string | null) =>
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { ready: Promise.resolve({ pushManager: { getSubscription: async () => (endpoint ? { endpoint } : null) } }) },
    });

  it("sends this browser's push endpoint with the seconds, so only this device is alerted", async () => {
    withSubscription("https://push.example/phone");
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendRestAlert(90)).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ seconds: 90, endpoint: "https://push.example/phone" });
  });

  it("leaves the endpoint out when the browser has no subscription", async () => {
    withSubscription(null);
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendRestAlert(90)).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ seconds: 90 });
  });

  it("doesn't wait forever for a service worker that never becomes ready", async () => {
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { ready: new Promise(() => {}) } });
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendRestAlert(90)).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ seconds: 90 });
  }, 5000);

  it("PUTs only the seconds left, DELETEs to clear", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendRestAlert(90)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/workout/rest-alert");
    expect(init).toMatchObject({ method: "PUT", body: JSON.stringify({ seconds: 90 }) });
    expect(await sendRestAlert(null)).toBe(true);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: "DELETE" });
  });

  it("never throws: offline or failing calls just report false", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    expect(await sendRestAlert(90)).toBe(false);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));
    expect(await sendRestAlert(90)).toBe(false);
    expect(spy.mock.calls.every((c) => c.every((a) => typeof a === "string" && !a.includes("90")))).toBe(true);
    spy.mockRestore();
  });
});
