import { describe, expect, it, vi } from "vitest";

/** Connect and callback: state cookie, outcomes, and that tokens are stored sealed, never sent to the browser. */
const saved: unknown[] = [];
vi.mock("./service.server", () => ({
  saveStravaConnection: async (_s: unknown, userId: string, _c: unknown, conn: unknown) => {
    saved.push({ userId, conn });
    return true;
  },
}));
const { startConnect, finishConnect } = await import("./connect.server");
const { STATE_COOKIE } = await import("./state");

const config = { clientId: "12345", clientSecret: "client-secret-value", tokenKey: Buffer.alloc(32, 2) };
const user = { supabase: {} as never, userId: "11111111-1111-4111-8111-111111111111" };
const origin = "https://fit.example.com";
const api = (ok = true) =>
  ({
    exchangeCode: vi.fn(async () =>
      ok ? { ok: true, data: { tokens: { accessToken: "access-1", refreshToken: "refresh-1", expiresAt: 2_000_000_000 }, athleteId: 42 }, rate: null } : { ok: false, reason: "rejected", status: 400, rate: null },
    ),
  }) as never;

function connect() {
  const res = startConnect(origin, user, config);
  const state = res.cookies.get(STATE_COOKIE)!.value;
  return { res, state };
}
const callback = (params: Record<string, string>) => new URL(`${origin}/api/strava/callback?${new URLSearchParams(params)}`);

describe("startConnect", () => {
  it("redirects to Strava with our callback and a state also kept in an httpOnly Lax cookie", () => {
    const { res, state } = connect();
    const to = new URL(res.headers.get("location")!);
    expect(to.host).toBe("www.strava.com");
    expect(to.searchParams.get("state")).toBe(state);
    expect(to.searchParams.get("redirect_uri")).toBe(`${origin}/api/strava/callback`);
    expect(to.searchParams.toString()).not.toContain("client-secret-value");
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/Path=\/api\/strava/);
  });

  it("sends signed-out people to log in and says when Strava isn't set up", () => {
    expect(startConnect(origin, null, config).headers.get("location")).toMatch(/\/login\?next=/);
    expect(startConnect(origin, user, null).headers.get("location")).toBe(`${origin}/more/connections?strava=off`);
  });
});

describe("finishConnect", () => {
  it("swaps the code on the server, stores the connection and clears the cookie", async () => {
    saved.length = 0;
    const { state } = connect();
    const res = await finishConnect(callback({ code: "abcdef1234567890", scope: "read,activity:write,activity:read", state }), state, user, config, { api: api() });
    expect(res.headers.get("location")).toBe(`${origin}/more/connections?strava=connected`);
    expect(res.headers.get("set-cookie")).toMatch(/Max-Age=0/);
    expect(saved).toEqual([{ userId: user.userId, conn: { tokens: { accessToken: "access-1", refreshToken: "refresh-1", expiresAt: 2_000_000_000 }, athleteId: 42, scope: "read,activity:write,activity:read" } }]);
    expect(JSON.stringify([...res.headers])).not.toContain("access-1");
  });

  it("refuses a missing or different cookie, or a state for another user", async () => {
    const { state } = connect();
    const q = callback({ code: "abcdef1234567890", scope: "activity:write", state });
    expect((await finishConnect(q, undefined, user, config, { api: api() })).headers.get("location")).toMatch(/strava=expired/);
    expect((await finishConnect(q, connect().state, user, config, { api: api() })).headers.get("location")).toMatch(/strava=expired/);
    expect((await finishConnect(q, state, { ...user, userId: "22222222-2222-4222-8222-222222222222" }, config, { api: api() })).headers.get("location")).toMatch(/strava=expired/);
  });

  it("handles a refusal, a missing upload permission and a failed exchange", async () => {
    const { state } = connect();
    expect((await finishConnect(callback({ error: "access_denied", state }), state, user, config, { api: api() })).headers.get("location")).toMatch(/strava=denied/);
    expect((await finishConnect(callback({ code: "abcdef1234567890", scope: "read,activity:read", state }), state, user, config, { api: api() })).headers.get("location")).toMatch(
      /strava=scope/,
    );
    expect((await finishConnect(callback({ code: "abcdef1234567890", scope: "activity:write", state }), state, user, config, { api: api(false) })).headers.get("location")).toMatch(
      /strava=error/,
    );
  });
});
