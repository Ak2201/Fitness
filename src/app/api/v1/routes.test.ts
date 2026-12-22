import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readResponseSchema } from "@/lib/api/read";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }));

const workouts = await import("./workouts/route");
const bodyWeight = await import("./body-weight/route");
const nutrition = await import("./nutrition/route");
const activity = await import("./activity/route");
const { generateToken } = await import("@/lib/shortcuts/tokens");

const { token, hash } = generateToken();
const get = (handler: (r: Request) => Promise<Response>, query = "", auth: string | null = `Bearer ${token}`) =>
  handler(new Request(`https://fitplan.example/api/v1/x${query}`, { headers: auth ? { authorization: auth } : {} }));
const read = async (r: Response) => ({ status: r.status, body: await r.json(), headers: r.headers });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T10:00:00Z"));
  rpc.mockReset().mockResolvedValue({ data: [], error: null });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("GET /api/v1/*: authentication", () => {
  it("401 without a well-formed Bearer key, before touching the database", async () => {
    for (const auth of [null, "Bearer nope", token, `Basic ${token}`]) {
      const r = await read(await get(workouts.GET, "", auth));
      expect(r.status).toBe(401);
      expect(r.body.error).toMatch(/key/i);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sends only the key's hash to the database", async () => {
    await get(workouts.GET);
    expect(rpc).toHaveBeenCalledWith("api_read", { p_token_hash: hash, p_kind: "workouts", p_from: "2026-11-23", p_to: "2026-12-22" });
    expect(JSON.stringify(rpc.mock.calls)).not.toContain(token);
  });

  it("maps database errors: unknown key 401, write-only key 403, rate limit 429, bad range 400, other 500", async () => {
    const cases: [string, number][] = [
      ["28000", 401],
      ["42501", 403],
      ["53400", 429],
      ["22023", 400],
      ["XX000", 500],
    ];
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const [code, status] of cases) {
      rpc.mockResolvedValueOnce({ data: null, error: { code, message: "detail with 81.5 kg" } });
      const r = await read(await get(nutrition.GET));
      expect(r.status, code).toBe(status);
      expect(JSON.stringify(r.body)).not.toContain("81.5");
      expect(r.headers.get("cache-control")).toBe("no-store");
    }
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("81.5");
    errorSpy.mockRestore();
  });

  it("a thrown client error is a 500 without details", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockRejectedValueOnce(Object.assign(new Error("boom 81.5"), { name: "TypeError" }));
    const r = await read(await get(activity.GET));
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain("boom");
    errorSpy.mockRestore();
  });
});

describe("GET /api/v1/*: date range", () => {
  it("400 for a bad, reversed or too-long range, without calling the database", async () => {
    for (const q of ["?from=2026-02-30", "?from=12/01/2026", "?from=2026-02-01&to=2026-01-01", "?from=2025-01-01&to=2026-01-02"]) {
      const r = await read(await get(bodyWeight.GET, q));
      expect(r.status, q).toBe(400);
      expect(r.headers.get("cache-control")).toBe("no-store");
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("passes a valid range through", async () => {
    await get(bodyWeight.GET, "?from=2026-01-01&to=2026-06-30");
    expect(rpc).toHaveBeenCalledWith("api_read", { p_token_hash: hash, p_kind: "body_weight", p_from: "2026-01-01", p_to: "2026-06-30" });
  });
});

describe("GET /api/v1/*: responses", () => {
  it("each route asks for its own kind and replies with the documented envelope", async () => {
    const routes: [(r: Request) => Promise<Response>, string, string][] = [
      [workouts.GET, "workouts", "workouts"],
      [bodyWeight.GET, "body_weight", "body-weight"],
      [nutrition.GET, "nutrition", "nutrition"],
      [activity.GET, "activity", "activity"],
    ];
    for (const [handler, dbKind, apiKind] of routes) {
      rpc.mockClear();
      const r = await read(await get(handler, "?from=2026-12-01&to=2026-12-07"));
      expect(rpc.mock.calls[0][1].p_kind).toBe(dbKind);
      expect(r.status).toBe(200);
      expect(readResponseSchema.parse(r.body)).toMatchObject({ kind: apiKind, from: "2026-12-01", to: "2026-12-07", count: 0, data: [] });
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(r.headers.get("access-control-allow-origin")).toBeNull();
    }
  });

  it("returns rows with units in the field names", async () => {
    rpc.mockResolvedValueOnce({ data: [{ date: "2026-12-03", weightKg: 81.4, bodyFatPct: 18.2 }], error: null });
    const r = await read(await get(bodyWeight.GET));
    expect(r.body).toMatchObject({ units: { weight: "kg", distance: "metres" }, count: 1, data: [{ date: "2026-12-03", weightKg: 81.4, bodyFatPct: 18.2 }] });
  });

  it("refuses to pass on rows that don't match the documented shape", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValueOnce({ data: [{ date: "2026-12-03", weightKg: "81.4 kg" }], error: null });
    const r = await read(await get(bodyWeight.GET));
    expect(r.status).toBe(500);
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("81.4");
    errorSpy.mockRestore();
  });
});
