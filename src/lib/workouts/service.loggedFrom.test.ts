import { describe, expect, it, vi } from "vitest";

/** Where a workout was started decides whether the FitPlan Sync Shortcut saves it to Apple Health. */
vi.mock("server-only", () => ({}));
vi.mock("./queries", () => ({ getOpenWorkout: vi.fn(async () => null) }));

const { startWorkoutFor } = await import("./service.server");

function fakeDb() {
  const inserts: Record<string, unknown>[] = [];
  const supabase = {
    from: () => ({
      insert: (values: Record<string, unknown>) => {
        inserts.push(values);
        return { select: () => ({ single: async () => ({ data: { id: "w1" }, error: null }) }) };
      },
    }),
  };
  return { inserts, ctx: { supabase: supabase as never, userId: "u1", today: "2026-12-01" } };
}

describe("startWorkoutFor: logged_from", () => {
  it("the watch app's workouts are marked 'watch' (it saves them to Health itself)", async () => {
    const { inserts, ctx } = fakeDb();
    expect(await startWorkoutFor(ctx, { kind: "empty" }, "watch")).toEqual({ ok: true, id: "w1", resumed: false });
    expect(inserts[0]).toMatchObject({ logged_from: "watch", performed_on: "2026-12-01" });
  });

  it("everything else keeps the column default ('web'), so the Shortcut offers it for Health", async () => {
    const { inserts, ctx } = fakeDb();
    await startWorkoutFor(ctx, { kind: "empty" });
    expect(inserts[0]).not.toHaveProperty("logged_from");
  });
});
