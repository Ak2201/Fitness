/** Phase 8 body progress in embedded Postgres: measurements, photo rows, and the photo bucket's folder rules. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb, expectErrorFor } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
let expectError: ReturnType<typeof expectErrorFor>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PHOTO = "11111111-1111-4111-8111-111111111111";
const pathA = `${A}/${PHOTO}.jpg`;

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  expectError = expectErrorFor(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await as(A, (tx) => tx.query("insert into public.body_measurements (measured_on, waist_cm, arm_cm) values ('2026-12-01', 88, 34)"));
  await as(A, (tx) => tx.query("insert into public.progress_photos (taken_on, pose, storage_path, width, height) values ('2026-12-01', 'front', $1, 1200, 1600)", [pathA]));
  await as(A, (tx) => tx.query("insert into storage.objects (bucket_id, name) values ('progress-photos', $1)", [pathA]));
});

describe("body_measurements", () => {
  it("owner only", async () => {
    expect((await as(A, (tx) => tx.query("select 1 from public.body_measurements"))).rows).toHaveLength(1);
    expect((await as(B, (tx) => tx.query("select 1 from public.body_measurements"))).rows).toHaveLength(0);
    expect((await as(null, (tx) => tx.query("select 1 from public.body_measurements"))).rows).toHaveLength(0);
    await expectError(B, "insert into public.body_measurements (user_id, measured_on, waist_cm) values ($1, '2026-12-02', 80)", [A], /row-level security/);
  });
  it("needs at least one measurement, in a believable range", async () => {
    await expectError(A, "insert into public.body_measurements (measured_on) values ('2026-12-03')", [], /check constraint/);
    await expectError(A, "insert into public.body_measurements (measured_on, waist_cm) values ('2026-12-03', 900)", [], /check constraint/);
  });
});

describe("progress photos", () => {
  it("rows are owner only, and a row must point into the owner's own folder", async () => {
    expect((await as(B, (tx) => tx.query("select 1 from public.progress_photos"))).rows).toHaveLength(0);
    await expectError(
      B,
      "insert into public.progress_photos (taken_on, pose, storage_path, width, height) values ('2026-12-01', 'front', $1, 1200, 1600)",
      [`${A}/22222222-2222-4222-8222-222222222222.jpg`],
      /check constraint/,
    );
  });

  it("the bucket is private with a 5 MB JPEG/WebP limit", async () => {
    const r = await db.query<{ public: boolean; size: number; allowed_mime_types: string[] }>(
      "select public, file_size_limit::int as size, allowed_mime_types from storage.buckets where id = 'progress-photos'",
    );
    expect(r.rows[0]).toEqual({ public: false, size: 5242880, allowed_mime_types: ["image/jpeg", "image/webp"] });
  });

  it("files: each user can only see, add and delete in their own folder", async () => {
    expect((await as(A, (tx) => tx.query("select 1 from storage.objects"))).rows).toHaveLength(1);
    expect((await as(B, (tx) => tx.query("select 1 from storage.objects"))).rows).toHaveLength(0);
    expect((await as(null, (tx) => tx.query("select 1 from storage.objects"))).rows).toHaveLength(0);
    await expectError(B, "insert into storage.objects (bucket_id, name) values ('progress-photos', $1)", [`${A}/x.jpg`], /row-level security/);
    await as(B, (tx) => tx.query("delete from storage.objects where name = $1", [pathA]));
    expect((await db.query("select 1 from storage.objects where name = $1", [pathA])).rows).toHaveLength(1);
    await as(B, (tx) => tx.query("insert into storage.objects (bucket_id, name) values ('progress-photos', $1)", [`${B}/mine.jpg`]));
  });
});

describe("AI usage", () => {
  it("accepts the weekly summary feature", async () => {
    await as(A, (tx) => tx.query("insert into public.ai_usage (feature) values ('weekly_summary')"));
    await expectError(A, "insert into public.ai_usage (feature) values ('made_up')", [], /check constraint/);
  });
});
