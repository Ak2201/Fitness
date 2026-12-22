import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleRestAlert } from "./route.server";

function fakeDb(settings: unknown = { restAlertPush: true }) {
  const upsert = vi.fn().mockResolvedValue({ error: null });
  const eq = vi.fn().mockResolvedValue({ error: null });
  const del = vi.fn(() => ({ eq }));
  const supabase = {
    from: vi.fn((table: string) => {
      if (table === "profiles")
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { workout_settings: settings } }) }) }) };
      return { upsert, delete: del };
    }),
  };
  return { supabase, upsert, del, eq };
}
const req = (method: string, body?: unknown, type = "application/json") =>
  new Request("https://fitplan.example/api/workout/rest-alert", {
    method,
    headers: { "content-type": type },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

let db: ReturnType<typeof fakeDb>;
beforeEach(() => {
  vi.useRealTimers();
  db = fakeDb();
});
const user = () => ({ supabase: db.supabase as never, userId: "u1" });

describe("PUT/DELETE /api/workout/rest-alert", () => {
  it("needs a signed-in user", async () => {
    expect((await handleRestAlert(req("PUT", { seconds: 90 }), null)).status).toBe(401);
    expect(db.upsert).not.toHaveBeenCalled();
  });

  it("sets created_at and due_at from the server clock", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-22T10:00:00.000Z") });
    const res = await handleRestAlert(req("PUT", { seconds: 90 }), user());
    expect(res.status).toBe(200);
    expect(db.upsert).toHaveBeenCalledWith(
      { user_id: "u1", created_at: "2026-12-22T10:00:00.000Z", due_at: "2026-12-22T10:01:30.000Z" },
      { onConflict: "user_id" },
    );
    vi.useRealTimers();
  });

  it("rejects bad lengths, extra fields and non-JSON posts", async () => {
    for (const body of [{ seconds: 0 }, { seconds: 901 }, { seconds: 2.5 }, { seconds: 90, endsAt: 1 }, {}])
      expect((await handleRestAlert(req("PUT", body), user())).status).toBe(400);
    expect((await handleRestAlert(req("PUT", { seconds: 90 }, "text/plain"), user())).status).toBe(415);
    expect((await handleRestAlert(req("POST", { seconds: 90 }), user())).status).toBe(405);
    expect(db.upsert).not.toHaveBeenCalled();
  });

  it("won't set an alert when the setting is off (and clears any left over)", async () => {
    db = fakeDb({ restAlertPush: false });
    expect((await handleRestAlert(req("PUT", { seconds: 90 }), user())).status).toBe(409);
    expect(db.upsert).not.toHaveBeenCalled();
    expect(db.eq).toHaveBeenCalledWith("user_id", "u1");
  });

  it("DELETE clears the user's alert", async () => {
    const res = await handleRestAlert(req("DELETE"), user());
    expect(res.status).toBe(200);
    expect(db.del).toHaveBeenCalled();
    expect(db.eq).toHaveBeenCalledWith("user_id", "u1");
  });

  it("reports a database failure without details", async () => {
    db.upsert.mockResolvedValue({ error: { code: "23514", message: "violates check" } });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await handleRestAlert(req("PUT", { seconds: 90 }), user());
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("violates");
    expect(spy).toHaveBeenCalledWith("[rest-alert] upsert failed", "23514");
    spy.mockRestore();
  });
});
