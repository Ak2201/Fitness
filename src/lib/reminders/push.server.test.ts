import { describe, expect, it, vi } from "vitest";
import { mapLimited, secretMatches, sendPush, vapidKeys } from "./push.server";

const target = { endpoint: "https://push.example/x", p256dh: "p".repeat(40), auth: "a".repeat(16) };
const msg = { title: "Lunch", body: "Log what you had for lunch.", url: "/food/add?meal=lunch", tag: "reminder-lunch" };
const keys = { publicKey: "pub", privateKey: "priv" };

describe("secretMatches", () => {
  const secret = "x".repeat(40);
  it("needs the exact configured secret of at least 32 characters", () => {
    expect(secretMatches(secret, secret)).toBe(true);
    expect(secretMatches(`${secret}y`, secret)).toBe(false);
    expect(secretMatches(null, secret)).toBe(false);
    expect(secretMatches("short", "short")).toBe(false); // too short to be a real secret
    expect(secretMatches(secret, undefined)).toBe(false);
  });
});

describe("vapidKeys", () => {
  it("needs both keys", () => {
    expect(vapidKeys({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b" })).toEqual({ publicKey: "a", privateKey: "b" });
    expect(vapidKeys({ NEXT_PUBLIC_VAPID_PUBLIC_KEY: "a" })).toBeNull();
  });
});

describe("sendPush", () => {
  it("sends the JSON message with VAPID details and a 30-minute lifetime", async () => {
    const send = vi.fn().mockResolvedValue({ statusCode: 201 });
    expect(await sendPush(target, msg, { subject: "https://app.example", keys }, send)).toBe("sent");
    const [sub, payload, options] = send.mock.calls[0];
    expect(sub).toEqual({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } });
    expect(JSON.parse(payload)).toEqual(msg);
    expect(options).toMatchObject({ TTL: 1800, vapidDetails: { subject: "https://app.example", publicKey: "pub", privateKey: "priv" } });
  });
  it("can send with a short life and high urgency", async () => {
    const send = vi.fn().mockResolvedValue({ statusCode: 201 });
    await sendPush(target, msg, { subject: "s", keys, ttl: 60, urgency: "high" }, send);
    expect(send.mock.calls[0][2]).toMatchObject({ TTL: 60, urgency: "high" });
  });
  it("404/410 mean the phone is gone; other errors are just failures", async () => {
    expect(await sendPush(target, msg, { subject: "s", keys }, vi.fn().mockRejectedValue({ statusCode: 410 }))).toBe("gone");
    expect(await sendPush(target, msg, { subject: "s", keys }, vi.fn().mockRejectedValue({ statusCode: 404 }))).toBe("gone");
    expect(await sendPush(target, msg, { subject: "s", keys }, vi.fn().mockRejectedValue({ statusCode: 500 }))).toBe("failed");
    expect(await sendPush(target, msg, { subject: "s", keys }, vi.fn().mockRejectedValue(new Error("network")))).toBe("failed");
  });
});

describe("mapLimited", () => {
  it("keeps order and never runs more than the limit at once", async () => {
    let running = 0;
    let peak = 0;
    const out = await mapLimited([1, 2, 3, 4, 5, 6], 2, async (n) => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return n * 10;
    });
    expect(out).toEqual([10, 20, 30, 40, 50, 60]);
    expect(peak).toBe(2);
  });
});
