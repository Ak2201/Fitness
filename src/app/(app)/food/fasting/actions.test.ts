import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Fasting actions with a fake Supabase: what gets written, and the friendly refusals. */
type Op = { table: string; calls: [string, unknown[]][] };
const ops: Op[] = [];
let respond: (op: Op) => { data?: unknown; error?: { code: string } | null } = () => ({});

function builder(op: Op) {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "insert", "update", "delete", "eq", "is", "order", "limit", "maybeSingle", "single"]) {
    b[m] = (...args: unknown[]) => {
      op.calls.push([m, args]);
      return b;
    };
  }
  b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: null, ...respond(op) });
  return b;
}
const fake = {
  from(table: string) {
    const op: Op = { table, calls: [] };
    ops.push(op);
    return builder(op);
  },
};
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ supabase: fake, userId: "user-1" }) }));
const revalidated: string[] = [];
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidated.push(p) }));
const logged: unknown[][] = [];
vi.mock("@/lib/log", () => ({ logFailure: (...a: unknown[]) => logged.push(a) }));

const { startFast, endFast, editFast, deleteFast } = await import("./actions");

const NOW = new Date("2026-12-22T12:00:00.000Z");
const H = 3_600_000;
const ago = (hours: number) => new Date(NOW.getTime() - hours * H).toISOString();
const ID = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f";
const has = (op: Op, method: string) => op.calls.some(([m]) => m === method);
const arg = (op: Op | undefined, method: string) => op?.calls.find(([m]) => m === method)?.[1][0] as Record<string, unknown> | undefined;
const writes = (method: string) => ops.filter((o) => o.table === "fasting_logs" && has(o, method));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  ops.length = 0;
  revalidated.length = 0;
  logged.length = 0;
  respond = () => ({});
});
afterEach(() => vi.useRealTimers());

describe("startFast", () => {
  it("starts now with the goal, for the signed-in user", async () => {
    expect(await startFast({ goalHours: 16 })).toEqual({ ok: true });
    expect(arg(writes("insert")[0], "insert")).toEqual({ user_id: "user-1", started_at: NOW.toISOString(), goal_hours: 16 });
    expect(revalidated).toEqual(expect.arrayContaining(["/food", "/food/fasting"]));
  });

  it("can start earlier (I started earlier)", async () => {
    expect(await startFast({ goalHours: 18, startedAt: ago(3) })).toEqual({ ok: true });
    expect(arg(writes("insert")[0], "insert")).toMatchObject({ started_at: ago(3), goal_hours: 18 });
  });

  it("refuses kindly when a fast is already running", async () => {
    respond = (op) => (op.table === "fasting_logs" && has(op, "select") ? { data: { id: ID } } : {});
    const r = await startFast({ goalHours: 16 });
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/already have a fast running/) });
    expect(writes("insert")).toHaveLength(0);
  });

  it("gives the same message if the database's one-running-fast rule catches a race", async () => {
    respond = (op) => (has(op, "insert") ? { error: { code: "23505" } } : {});
    expect(await startFast({ goalHours: 16 })).toMatchObject({ ok: false, error: expect.stringMatching(/already have a fast running/) });
  });

  it("allows long goals (they are flagged in the app, not blocked) but validates the bounds", async () => {
    expect(await startFast({ goalHours: 96 })).toEqual({ ok: true });
    expect(await startFast({ goalHours: 200 })).toMatchObject({ ok: false, fieldErrors: { goalHours: expect.any(String) } });
    expect(await startFast({ goalHours: 16, startedAt: ago(60) })).toMatchObject({ ok: false, fieldErrors: { startedAt: expect.any(String) } });
  });

  it("logs only a fixed step and the error code on failure", async () => {
    respond = (op) => (has(op, "insert") ? { error: { code: "XX000" } } : {});
    expect(await startFast({ goalHours: 16 })).toMatchObject({ ok: false });
    expect(logged).toEqual([["fasting", "start", { code: "XX000" }]]);
  });
});

describe("endFast", () => {
  it("ends a running fast now", async () => {
    respond = (op) => (has(op, "select") ? { data: { id: ID, started_at: ago(16), ended_at: null } } : {});
    expect(await endFast({ id: ID })).toEqual({ ok: true });
    const update = writes("update")[0];
    expect(arg(update, "update")).toEqual({ ended_at: NOW.toISOString() });
    expect(update.calls).toEqual(expect.arrayContaining([["eq", ["id", ID]], ["eq", ["user_id", "user-1"]], ["is", ["ended_at", null]]]));
    expect(revalidated).toContain("/food/fasting");
  });

  it("says so when the fast is gone or already ended", async () => {
    expect(await endFast({ id: ID })).toMatchObject({ ok: false, error: expect.stringMatching(/find/) });
    respond = (op) => (has(op, "select") ? { data: { id: ID, started_at: ago(16), ended_at: ago(1) } } : {});
    expect(await endFast({ id: ID })).toMatchObject({ ok: false, error: expect.stringMatching(/already ended/) });
    expect(writes("update")).toHaveLength(0);
  });

  it("asks for an end time when the fast ran past the 7 days that can be stored", async () => {
    respond = (op) => (has(op, "select") ? { data: { id: ID, started_at: ago(24 * 8), ended_at: null } } : {});
    expect(await endFast({ id: ID })).toMatchObject({ ok: false, error: expect.stringMatching(/7 days/) });
    expect(writes("update")).toHaveLength(0);
  });

  it("validates the id", async () => {
    expect(await endFast({ id: "x" })).toMatchObject({ ok: false });
    expect(ops).toHaveLength(0);
  });
});

describe("editFast", () => {
  it("changes the start and end of the user's fast", async () => {
    respond = (op) => (has(op, "select") ? { data: { id: ID, created_at: ago(30) } } : {});
    expect(await editFast({ id: ID, startedAt: ago(40), endedAt: ago(24) })).toEqual({ ok: true });
    const update = writes("update")[0];
    expect(arg(update, "update")).toEqual({ started_at: ago(40), ended_at: ago(24) });
    expect(update.calls).toEqual(expect.arrayContaining([["eq", ["user_id", "user-1"]]]));
  });

  it("refuses a start later than when the fast was logged", async () => {
    respond = (op) => (has(op, "select") ? { data: { id: ID, created_at: ago(30) } } : {});
    expect(await editFast({ id: ID, startedAt: ago(20), endedAt: ago(4) })).toMatchObject({ ok: false, fieldErrors: { startedAt: expect.any(String) } });
    expect(writes("update")).toHaveLength(0);
  });

  it("refuses an end before the start, or someone else's fast", async () => {
    expect(await editFast({ id: ID, startedAt: ago(4), endedAt: ago(10) })).toMatchObject({ ok: false, fieldErrors: { endedAt: expect.any(String) } });
    expect(await editFast({ id: ID, startedAt: ago(10), endedAt: ago(4) })).toMatchObject({ ok: false, error: expect.stringMatching(/find/) });
    expect(writes("update")).toHaveLength(0);
  });
});

describe("deleteFast", () => {
  it("deletes only the user's own fast", async () => {
    expect(await deleteFast({ id: ID })).toEqual({ ok: true });
    expect(writes("delete")[0].calls).toEqual(expect.arrayContaining([["eq", ["id", ID]], ["eq", ["user_id", "user-1"]]]));
    expect(revalidated).toEqual(expect.arrayContaining(["/food", "/food/fasting"]));
  });

  it("validates the id", async () => {
    expect(await deleteFast({ id: 1 })).toMatchObject({ ok: false });
  });
});
