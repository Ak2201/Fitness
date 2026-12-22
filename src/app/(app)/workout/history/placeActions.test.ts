import { beforeEach, describe, expect, it, vi } from "vitest";

const getWorkoutsAtPlace = vi.fn();
const fakeClient = { tag: "rls-client" };
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fakeClient, userId: "u1" }) }));
vi.mock("@/lib/workouts/queries", () => ({ getWorkoutsAtPlace: (...a: unknown[]) => getWorkoutsAtPlace(...a) }));

const { loadWorkoutsAtPlace } = await import("./placeActions");

beforeEach(() => {
  getWorkoutsAtPlace.mockReset().mockResolvedValue({ items: [], hasMore: false });
});

describe("loadWorkoutsAtPlace", () => {
  it("validates, trims and queries with the user's client", async () => {
    getWorkoutsAtPlace.mockResolvedValue({ items: [{ id: "w1" }], hasMore: true });
    expect(await loadWorkoutsAtPlace({ place: "  Home  gym ", offset: 30 })).toEqual({ ok: true, items: [{ id: "w1" }], hasMore: true });
    expect(getWorkoutsAtPlace).toHaveBeenCalledWith(fakeClient, "Home gym", 30);
  });

  it("rejects bad input without querying", async () => {
    for (const bad of [null, {}, { place: "" }, { place: "Park", offset: -30 }, { place: "x".repeat(61) }]) {
      expect(await loadWorkoutsAtPlace(bad)).toEqual({ ok: false, error: "Choose a place." });
    }
    expect(getWorkoutsAtPlace).not.toHaveBeenCalled();
  });

  it("logs only the error code, never the place", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    getWorkoutsAtPlace.mockRejectedValue(Object.assign(new Error("x"), { code: "PGRST301" }));
    const res = await loadWorkoutsAtPlace({ place: "Secret gym" });
    expect(res.ok).toBe(false);
    expect(spy).toHaveBeenCalledWith("[workout] historyAtPlace failed", "PGRST301");
    expect(JSON.stringify(spy.mock.calls)).not.toContain("Secret");
    spy.mockRestore();
  });
});
