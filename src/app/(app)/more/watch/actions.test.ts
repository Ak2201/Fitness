import { beforeEach, describe, expect, it, vi } from "vitest";

/** Pairing actions with a fake Supabase: who may hand a session to a watch, and what gets stored. */
type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null; count?: number | null } = () => ({});

function builder(op: Op) {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "delete", "eq", "is", "lt", "order", "maybeSingle", "single"]) {
    b[m] = (...args: unknown[]) => {
      op.calls.push([m, args]);
      return b;
    };
  }
  b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, count: null, ...respond(op) });
  return b;
}
const OWN_SESSION = "11111111-1111-4111-8111-111111111111";
const WATCH_SESSION = "22222222-2222-4222-8222-222222222222";
const fake = {
  from(table: string) {
    const op: Op = { table, calls: [] };
    ops.push(op);
    return builder(op);
  },
  rpc(fn: string, args: unknown) {
    const op: Op = { table: `rpc:${fn}`, calls: [["rpc", [args]]] };
    ops.push(op);
    return builder(op);
  },
  auth: { getClaims: async () => ({ data: { claims: { sub: "user-1", session_id: OWN_SESSION } } }) },
};
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fake, userId: "user-1" }) }));
let tokenOwner: { userId: string; sessionId: string } | null = { userId: "user-1", sessionId: WATCH_SESSION };
vi.mock("@/lib/watch/route.server", () => ({ verifyAccessToken: async () => tokenOwner }));

const { createWatchPairing, createShortcutKey, signOutWatch } = await import("./actions");
const { hashShortcutKey, openTokens } = await import("@/lib/watch/shortcutKey");
const { randomBytes } = await import("node:crypto");
const { decryptPayload, hashPairingCode } = await import("@/lib/watch/pairing");

const input = { accessToken: "a".repeat(40), refreshToken: "refresh-for-watch", name: "Gym watch" };
const inserted = (table: string) => ops.find((o) => o.table === table && o.calls.some(([m]) => m === "insert"))?.calls.find(([m]) => m === "insert")?.[1][0] as Record<string, unknown> | undefined;

beforeEach(() => {
  ops.length = 0;
  tokenOwner = { userId: "user-1", sessionId: WATCH_SESSION };
  respond = (op) => {
    if (op.table === "watch_devices" && op.calls.some(([m]) => m === "insert")) return { data: { id: "device-1" } };
    if (op.table === "watch_devices" && op.calls.some(([m, a]) => m === "select" && (a[1] as { head?: boolean } | undefined)?.head)) return { count: 1 };
    return {};
  };
});

describe("createWatchPairing", () => {
  it("stores the watch with its session, and the code only as a hash with the token encrypted by it", async () => {
    const r = await createWatchPairing(input);
    if (!r.ok) throw new Error(r.error);
    expect(r.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(inserted("watch_devices")).toEqual({ user_id: "user-1", name: "Gym watch", session_id: WATCH_SESSION });
    const pairing = inserted("watch_pairings")!;
    expect(pairing.code_hash).toBe(hashPairingCode(r.code));
    expect(JSON.stringify(pairing)).not.toContain("refresh-for-watch");
    expect(JSON.stringify(pairing)).not.toContain(r.code);
    expect(await decryptPayload(pairing.payload as string, r.code)).toBe("refresh-for-watch");
    const minutes = (Date.parse(pairing.expires_at as string) - Date.now()) / 60000;
    expect(minutes).toBeGreaterThan(9.9);
    expect(minutes).toBeLessThanOrEqual(10);
  });

  it("refuses a token that belongs to someone else or is this browser's own session", async () => {
    tokenOwner = { userId: "user-2", sessionId: WATCH_SESSION };
    expect(await createWatchPairing(input)).toMatchObject({ ok: false });
    tokenOwner = { userId: "user-1", sessionId: OWN_SESSION };
    expect(await createWatchPairing(input)).toMatchObject({ ok: false });
    tokenOwner = null;
    expect(await createWatchPairing(input)).toMatchObject({ ok: false });
    expect(inserted("watch_pairings")).toBeUndefined();
  });

  it("at the watch limit, ends the session it was handed instead of leaving it open", async () => {
    respond = (op) => {
      if (op.table === "watch_devices" && op.calls.some(([m]) => m === "insert")) return { data: { id: "throwaway" } };
      if (op.table === "watch_devices" && op.calls.some(([m, a]) => m === "select" && (a[1] as { head?: boolean } | undefined)?.head)) return { count: 5 };
      return {};
    };
    expect(await createWatchPairing(input)).toMatchObject({ ok: false, error: /up to 5/ });
    expect(ops.some((o) => o.table === "rpc:watch_sign_out" && JSON.stringify(o.calls).includes("throwaway"))).toBe(true);
    expect(inserted("watch_pairings")).toBeUndefined();
  });

  it("validates input", async () => {
    expect(await createWatchPairing({ ...input, refreshToken: "" })).toMatchObject({ ok: false });
    expect(await createWatchPairing({ ...input, name: "x".repeat(41) })).toMatchObject({ ok: false });
  });
});

describe("signOutWatch", () => {
  it("goes through watch_sign_out (which ends the session) and checks the id", async () => {
    expect(await signOutWatch({ id: "nope" })).toMatchObject({ ok: false });
    expect(await signOutWatch({ id: "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1" })).toEqual({ ok: true });
    expect(ops.at(-1)?.table).toBe("rpc:watch_sign_out");
  });
});

describe("createShortcutKey", () => {
  const secret = randomBytes(32);
  const keyInput = { accessToken: "a".repeat(40), refreshToken: "refresh-for-shortcut", timezone: "Asia/Kolkata" };

  it("stores a shortcut device with the key's hash and the session sealed with the server secret", async () => {
    process.env.WATCH_KEY_SECRET = secret.toString("base64");
    const r = await createShortcutKey(keyInput);
    if (!r.ok) throw new Error(r.error);
    expect(r.key).toMatch(/^fw_[A-Za-z0-9_-]{43}$/);
    const row = inserted("watch_devices")!;
    expect(row).toMatchObject({ user_id: "user-1", kind: "shortcut", session_id: WATCH_SESSION, key_hash: hashShortcutKey(r.key), timezone: "Asia/Kolkata" });
    expect(JSON.stringify(row)).not.toContain(r.key);
    expect(JSON.stringify(row)).not.toContain("refresh-for-shortcut");
    expect(openTokens(row.token_blob as string, secret)).toMatchObject({ refreshToken: "refresh-for-shortcut", expiresAt: null });
    delete process.env.WATCH_KEY_SECRET;
  });

  it("refuses someone else's or this browser's session, and without a secret ends the session it was handed", async () => {
    process.env.WATCH_KEY_SECRET = secret.toString("base64");
    tokenOwner = { userId: "user-2", sessionId: WATCH_SESSION };
    expect(await createShortcutKey(keyInput)).toMatchObject({ ok: false });
    tokenOwner = { userId: "user-1", sessionId: OWN_SESSION };
    expect(await createShortcutKey(keyInput)).toMatchObject({ ok: false });
    delete process.env.WATCH_KEY_SECRET;
    tokenOwner = { userId: "user-1", sessionId: WATCH_SESSION };
    expect(await createShortcutKey(keyInput)).toMatchObject({ ok: false, error: /switched on/ });
    expect(ops.some((o) => o.table === "rpc:watch_sign_out")).toBe(true);
  });
});
