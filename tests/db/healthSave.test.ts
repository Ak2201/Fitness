/**
 * Phase 16: phone workouts saved to Apple Health by the FitPlan Sync Shortcut, end to end against the real migrations.
 * Only web workouts are offered; marking saves them once, for the token owner only; and when the Shortcut reads the
 * saved workout back from Health, the existing gym-session rule in shortcut_health_sync skips it.
 */
import { createHash } from "node:crypto";
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { normalizeShortcutWorkouts } from "@/lib/activity/shortcutSync";
import { toHealthWorkouts, type PendingWorkout } from "@/lib/health/healthSave";
import { pendingRowsSchema } from "@/lib/validation/healthSave";
import { asUser, createDb } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const HASH_A = hash("token-a");
const HASH_B = hash("token-b");

const pending = async (h: string) =>
  (await as(null, (tx) => tx.query<{ r: PendingWorkout[] }>("select public.shortcut_health_pending($1) as r", [h]))).rows[0].r;
const markSaved = async (h: string, ids: string[]) =>
  (await as(null, (tx) => tx.query<{ n: number }>("select public.shortcut_health_mark_saved($1, $2) as n", [h, ids]))).rows[0].n;
const insertWorkout = async (user: string, startedAt: string, extra = "", extraValue = "") =>
  (
    await as(user, (tx) =>
      tx.query<{ id: string }>(
        `insert into public.workout_logs (name, performed_on, started_at, finished_at${extra ? `, ${extra}` : ""})
         values ('Push', ($1::timestamptz)::date, $1::timestamptz, $1::timestamptz + interval '55 minutes'${extra ? ", $2" : ""}) returning id`,
        extra ? [startedAt, extraValue] : [startedAt],
      ),
    )
  ).rows[0].id;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await as(A, (tx) => tx.query("insert into public.access_tokens (name, token_hash, prefix) values ('a', $1, 'fp_aaa')", [HASH_A]));
  await as(B, (tx) => tx.query("insert into public.access_tokens (name, token_hash, prefix) values ('b', $1, 'fp_bbb')", [HASH_B]));
});

describe("Apple Health save through the FitPlan Sync Shortcut", () => {
  it("offers only the owner's web workouts; watch and imported ones never", async () => {
    const start = new Date(Date.now() - 2 * 3600_000);
    start.setUTCSeconds(37, 250);
    const web = await insertWorkout(A, start.toISOString());
    await insertWorkout(A, new Date(Date.now() - 26 * 3600_000).toISOString(), "logged_from", "watch");
    await insertWorkout(A, new Date(Date.now() - 50 * 3600_000).toISOString(), "logged_from", "import");
    const other = await insertWorkout(B, new Date(Date.now() - 3 * 3600_000).toISOString());

    const rows = await pending(HASH_A);
    expect(rows.map((r) => r.id)).toEqual([web]);
    const [w] = toHealthWorkouts(rows, null);
    expect(w).toMatchObject({ id: web, type: "Traditional Strength Training", minutes: 55, kcalEstimated: true });

    // B's token can't mark A's workout, and A's can't mark B's.
    expect(await markSaved(HASH_B, [web])).toBe(0);
    expect(await markSaved(HASH_A, [other])).toBe(0);
    expect((await pending(HASH_B)).map((r) => r.id)).toEqual([other]);

    // Read back from Health by the FitPlan Sync: same start (to the second), strength → skipped by the 3-minute rule.
    const { rows: back } = normalizeShortcutWorkouts([{ type: w.type, start: w.start, minutes: w.minutes, kcal: w.kcal }], "Asia/Kolkata");
    const today = back[0].performedOn;
    const added = (
      await as(null, (tx) =>
        tx.query<{ r: { workoutsAdded: number } }>("select public.shortcut_health_sync($1, $2::date, null, null, null, $3::jsonb) as r", [HASH_A, today, JSON.stringify(back)]),
      )
    ).rows[0].r.workoutsAdded;
    expect(added).toBe(0);

    expect(await markSaved(HASH_A, [web])).toBe(1);
    expect(await markSaved(HASH_A, [web])).toBe(0); // once only
    expect(await pending(HASH_A)).toEqual([]);
  });
});

describe("Phase 17: the latest weigh-in comes with the pending workouts", () => {
  type Row = PendingWorkout & { weightKg: number | null };
  const rowsFor = async (h: string) => (await pending(h)) as Row[];

  it("null without a weigh-in; the latest one wins; never another user's", async () => {
    const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const HASH_C = hash("token-c");
    await db.query("insert into auth.users (id) values ($1)", [C]);
    await as(C, (tx) => tx.query("insert into public.access_tokens (name, token_hash, prefix) values ('c', $1, 'fp_ccc')", [HASH_C]));
    await insertWorkout(C, new Date(Date.now() - 3600_000).toISOString());
    await as(B, (tx) => tx.query("insert into public.body_metrics (measured_on, weight_kg) values (current_date, 99.5)"));

    let rows = await rowsFor(HASH_C);
    expect(rows).toHaveLength(1);
    expect(rows[0].weightKg).toBeNull();
    expect(pendingRowsSchema.safeParse(rows).success).toBe(true);

    await as(C, (tx) => tx.query("insert into public.body_metrics (measured_on, weight_kg) values (current_date - 10, 84.2), (current_date - 1, 82.4)"));
    rows = await rowsFor(HASH_C);
    expect(Number(rows[0].weightKg)).toBe(82.4);
    expect(pendingRowsSchema.safeParse(rows).success).toBe(true); // the route's schema accepts the real function output
    expect(toHealthWorkouts(rows, rows[0].weightKg)[0].kcal).toBe(toHealthWorkouts(rows, 82.4)[0].kcal);
  });

  it("stays token-only: anon may call it, signed-in sessions may not", async () => {
    const can = async (role: string) =>
      (await db.query<{ ok: boolean }>(`select has_function_privilege('${role}', 'public.shortcut_health_pending(text)', 'execute') as ok`)).rows[0].ok;
    expect(await can("anon")).toBe(true);
    expect(await can("authenticated")).toBe(false);
  });
});
