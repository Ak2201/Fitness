import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.fn();
vi.mock("web-push", () => ({ default: { sendNotification: (...a: unknown[]) => sendNotification(...a) } }));
const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }));

const { POST } = await import("./route");

const SECRET = "c".repeat(40);
const sub = {
  kind: "lunch",
  endpoint: "https://push.example/ok",
  p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "tBHItJI5svbpez7KI4CCXg",
};
const post = (body: unknown, auth = `Bearer ${SECRET}`) =>
  POST(new Request("https://fitplan.example/api/cron/reminders", { method: "POST", headers: { authorization: auth }, body: JSON.stringify(body) }));

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
  vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
  sendNotification.mockReset().mockResolvedValue({ statusCode: 201 });
  rpc.mockReset().mockResolvedValue({ data: 1, error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/cron/reminders", () => {
  it("refuses requests without the right secret", async () => {
    expect((await post({ reminders: [sub] }, "Bearer wrong")).status).toBe(401);
    expect((await post({ reminders: [sub] }, "")).status).toBe(401);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("sends the generic message for each due reminder", async () => {
    const res = await post({ reminders: [sub, { ...sub, kind: "gym", endpoint: "https://push.example/2" }] });
    expect(await res.json()).toEqual({ sent: 2, gone: 0, failed: 0 });
    const payloads = sendNotification.mock.calls.map((c) => JSON.parse(c[1] as string));
    expect(payloads.map((p) => p.title)).toEqual(["Lunch", "Gym day"]);
    expect(sendNotification.mock.calls[0][2]).toMatchObject({ vapidDetails: { subject: "https://fitplan.example" } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("tells the database which phones are gone", async () => {
    sendNotification.mockImplementation(async (s: { endpoint: string }) => {
      if (s.endpoint.endsWith("/dead")) throw { statusCode: 410 };
      return { statusCode: 201 };
    });
    const res = await post({ reminders: [sub, { ...sub, endpoint: "https://push.example/dead" }] });
    expect(await res.json()).toEqual({ sent: 1, gone: 1, failed: 0 });
    expect(rpc).toHaveBeenCalledWith("forget_push_subscriptions", { p_secret: SECRET, p_endpoints: ["https://push.example/dead"] });
  });

  it("rejects malformed bodies and says when push isn't configured", async () => {
    expect((await post({ reminders: [{ ...sub, kind: "snack" }] })).status).toBe(400);
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    expect((await post({ reminders: [sub] })).status).toBe(503);
  });
});
