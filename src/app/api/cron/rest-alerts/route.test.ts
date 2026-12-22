import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.fn();
vi.mock("web-push", () => ({ default: { sendNotification: (...a: unknown[]) => sendNotification(...a) } }));
const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }));

const { POST } = await import("./route");

const SECRET = "c".repeat(40);
const alert = {
  endpoint: "https://push.example/ok",
  p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
  auth: "tBHItJI5svbpez7KI4CCXg",
};
const post = (body: unknown, auth = `Bearer ${SECRET}`) =>
  POST(
    new Request("https://fitplan.example/api/cron/rest-alerts", {
      method: "POST",
      headers: { authorization: auth },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "pub");
  vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
  vi.stubEnv("VAPID_SUBJECT", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_x");
  sendNotification.mockReset().mockResolvedValue({ statusCode: 201 });
  rpc.mockReset().mockResolvedValue({ data: 1, error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/cron/rest-alerts", () => {
  it("refuses requests without the right secret", async () => {
    expect((await post({ alerts: [alert] }, "Bearer wrong")).status).toBe(401);
    expect((await post({ alerts: [alert] }, "")).status).toBe(401);
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("sends the fixed message, short-lived and urgent, replacing the last alert", async () => {
    const res = await post({ alerts: [alert, { ...alert, endpoint: "https://push.example/2" }] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 2, gone: 0, failed: 0 });
    const [sub, payload, options] = sendNotification.mock.calls[0];
    expect(sub).toEqual({ endpoint: alert.endpoint, keys: { p256dh: alert.p256dh, auth: alert.auth } });
    expect(JSON.parse(payload as string)).toEqual({
      title: "Rest is over",
      body: "Time for your next set.",
      url: "/workout",
      tag: "rest-over",
      renotify: true,
      onlyWhenAway: true,
    });
    expect(options).toMatchObject({ TTL: 60, urgency: "high", vapidDetails: { subject: "https://fitplan.example" } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("tells the database which phones are gone and counts failures", async () => {
    sendNotification.mockImplementation(async (s: { endpoint: string }) => {
      if (s.endpoint.endsWith("/dead")) throw { statusCode: 410 };
      if (s.endpoint.endsWith("/busy")) throw { statusCode: 503 };
      return { statusCode: 201 };
    });
    const res = await post({ alerts: [alert, { ...alert, endpoint: "https://push.example/dead" }, { ...alert, endpoint: "https://push.example/busy" }] });
    expect(await res.json()).toEqual({ sent: 1, gone: 1, failed: 1 });
    expect(rpc).toHaveBeenCalledWith("forget_push_subscriptions", { p_secret: SECRET, p_endpoints: ["https://push.example/dead"] });
  });

  it("an empty batch sends nothing", async () => {
    expect(await (await post({ alerts: [] })).json()).toEqual({ sent: 0, gone: 0, failed: 0 });
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("rejects malformed or oversized bodies and says when push isn't configured", async () => {
    expect((await post("{nope")).status).toBe(400);
    expect((await post({ alerts: [{ ...alert, endpoint: "http://push.example/x" }] })).status).toBe(400);
    expect((await post({ alerts: Array(501).fill(alert) })).status).toBe(400);
    expect((await post({ reminders: [alert] })).status).toBe(400);
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    expect((await post({ alerts: [alert] })).status).toBe(503);
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
