/** Phase 5 tables in embedded Postgres: activity_logs, daily_energy, body_metrics.source. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const EXT = "ah-0123456789abcdef";

const IMPORT_WORKOUT = `insert into public.activity_logs (performed_on, type, name, duration_min, calories, calories_estimated, source, external_id)
  values ('2026-11-30', 'badminton', 'Badminton', 62.5, 455, false, 'apple_health_import', $1)
  on conflict (user_id, external_id) do nothing returning id`;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
});

describe("activity_logs", () => {
  it("stores a manual activity with its estimate", async () => {
    await as(A, (tx) =>
      tx.query("insert into public.activity_logs (performed_on, type, duration_min, intensity, calories, met) values ('2026-11-30', 'walking', 30, 'moderate', 98, 3.8)"),
    );
    const { rows } = await as(A, (tx) => tx.query<{ source: string; calories_estimated: boolean }>("select source, calories_estimated from public.activity_logs"));
    expect(rows).toEqual([{ source: "manual", calories_estimated: true }]);
  });

  it("re-importing the same Apple workout adds nothing", async () => {
    const first = await as(A, (tx) => tx.query(IMPORT_WORKOUT, [EXT]));
    const second = await as(A, (tx) => tx.query(IMPORT_WORKOUT, [EXT]));
    expect([first.rows.length, second.rows.length]).toEqual([1, 0]);
    // another user importing the same workout id is separate
    expect((await as(B, (tx) => tx.query(IMPORT_WORKOUT, [EXT]))).rows).toHaveLength(1);
  });

  it("imports need an external id and manual entries mustn't have one", async () => {
    await expectError(A, "insert into public.activity_logs (performed_on, type, duration_min, calories, source) values ('2026-11-30', 'running', 30, 300, 'apple_health_import')", [], /check constraint/);
    await expectError(A, "insert into public.activity_logs (performed_on, type, duration_min, calories, external_id) values ('2026-11-30', 'running', 30, 300, $1)", ["ah-1111111111111111"], /check constraint/);
  });

  it.each([
    ["unknown type", "'quidditch', 30, 100"],
    ["zero minutes", "'running', 0, 100"],
    ["over a day", "'running', 1441, 100"],
    ["over 5000 kcal", "'running', 60, 5001"],
  ])("rejects %s", async (_l, values) => {
    await expectError(A, `insert into public.activity_logs (performed_on, type, duration_min, calories) values ('2026-11-30', ${values})`, [], /check constraint/);
  });
});

describe("daily_energy", () => {
  it("one row per day per source; upsert updates it", async () => {
    const upsert = "insert into public.daily_energy (logged_on, active_kcal) values ('2026-11-30', $1) on conflict (user_id, logged_on, source) do update set active_kcal = excluded.active_kcal";
    await as(A, (tx) => tx.query(upsert, [500]));
    await as(A, (tx) => tx.query(upsert, [520]));
    const { rows } = await as(A, (tx) => tx.query<{ active_kcal: string }>("select active_kcal from public.daily_energy"));
    expect(rows).toEqual([{ active_kcal: "520.0" }]);
  });

  it("rejects impossible totals", async () => {
    await expectError(A, "insert into public.daily_energy (logged_on, active_kcal) values ('2026-12-01', 20000)", [], /check constraint/);
  });
});

describe("weigh-in source", () => {
  it("imports never overwrite a manual weigh-in", async () => {
    await as(A, (tx) => tx.query("insert into public.body_metrics (measured_on, weight_kg) values ('2026-11-30', 80.4)"));
    await as(A, (tx) =>
      tx.query(
        "insert into public.body_metrics (measured_on, weight_kg, source) values ('2026-11-30', 80.9, 'apple_health_import'), ('2026-12-01', 80.0, 'apple_health_import') on conflict (user_id, measured_on) do nothing",
      ),
    );
    const { rows } = await as(A, (tx) =>
      tx.query<{ measured_on: string; weight_kg: string; source: string }>("select measured_on::text, weight_kg, source from public.body_metrics order by measured_on"),
    );
    expect(rows).toEqual([
      { measured_on: "2026-11-30", weight_kg: "80.40", source: "manual" },
      { measured_on: "2026-12-01", weight_kg: "80.00", source: "apple_health_import" },
    ]);
  });
});

describe("isolation", () => {
  it("B can't see or change A's activity or energy", async () => {
    const seen = await as(B, async (tx) => [
      (await tx.query("select 1 from public.activity_logs where user_id = $1", [A])).rows.length,
      (await tx.query("select 1 from public.daily_energy")).rows.length,
      (await tx.query("update public.activity_logs set calories = 1 where user_id = $1 returning id", [A])).rows.length,
      (await tx.query("delete from public.daily_energy returning logged_on")).rows.length,
    ]);
    expect(seen).toEqual([0, 0, 0, 0]);
  });

  it("B can't insert rows owned by A", async () => {
    await expectError(B, "insert into public.daily_energy (user_id, logged_on, active_kcal) values ($1, '2026-11-29', 100)", [A], /row-level security/);
    await expectError(B, "insert into public.activity_logs (user_id, performed_on, type, duration_min, calories) values ($1, '2026-11-29', 'running', 30, 300)", [A], /row-level security/);
  });

  it("signed-out users see nothing", async () => {
    const seen = await as(null, async (tx) => [
      (await tx.query("select 1 from public.activity_logs")).rows.length,
      (await tx.query("select 1 from public.daily_energy")).rows.length,
    ]);
    expect(seen).toEqual([0, 0]);
  });
});
