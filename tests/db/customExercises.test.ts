/** Custom exercises in embedded Postgres: owners edit and archive only their own rows; the library stays read-only. */
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { asUser, createDb } from "./helpers";

let db: PGlite;
let as: <T>(userId: string | null, fn: (tx: Transaction) => Promise<T>) => Promise<T>;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MINE = "custom-aaaaaaaaaa";

const insertCustom = (userId: string, slug: string) =>
  as(userId, (tx) =>
    tx.query(
      `insert into public.exercises (slug, name, primary_muscle, equipment, pattern, mechanic, level, tracking_type, user_id)
       values ($1, 'Sled Push', 'quads', 'machine', 'squat', 'compound', 'beginner', 'weight_distance', $2)`,
      [slug, userId],
    ),
  );

beforeAll(async () => {
  db = await createDb();
  as = asUser(db);
  await db.query("insert into auth.users (id) values ($1), ($2)", [A, B]);
  await insertCustom(A, MINE);
});

describe("custom exercise edits and archiving", () => {
  it("the owner can edit name, muscles, equipment and tracking type", async () => {
    const { rows } = await as(A, (tx) =>
      tx.query<{ slug: string }>(
        `update public.exercises set name = 'Prowler Push', secondary_muscles = array['glutes','calves'], equipment = 'bodyweight',
           tracking_type = 'distance_duration' where slug = $1 returning slug`,
        [MINE],
      ),
    );
    expect(rows).toEqual([{ slug: MINE }]);
  });

  it("the owner can archive and restore; archived rows stay readable for history", async () => {
    await as(A, (tx) => tx.query("update public.exercises set archived_at = now() where slug = $1", [MINE]));
    const { rows } = await as(A, (tx) => tx.query<{ archived: boolean }>("select archived_at is not null as archived from public.exercises where slug = $1", [MINE]));
    expect(rows).toEqual([{ archived: true }]);
    await as(A, (tx) => tx.query("update public.exercises set archived_at = null where slug = $1", [MINE]));
  });

  it("another user can neither see, edit nor archive it (the update matches no rows)", async () => {
    const seen = await as(B, (tx) => tx.query("select slug from public.exercises where slug = $1", [MINE]));
    expect(seen.rows).toEqual([]);
    const upd = await as(B, (tx) => tx.query("update public.exercises set archived_at = now(), name = 'Hacked' where slug = $1 returning slug", [MINE]));
    expect(upd.rows).toEqual([]);
    const { rows } = await db.query<{ name: string; archived_at: string | null }>("select name, archived_at from public.exercises where slug = $1", [MINE]);
    expect(rows[0]).toMatchObject({ name: "Prowler Push", archived_at: null });
  });

  it("library exercises can't be edited or archived by users", async () => {
    const upd = await as(A, (tx) => tx.query("update public.exercises set archived_at = now() where slug = 'push-up' returning slug"));
    expect(upd.rows).toEqual([]);
  });
});
