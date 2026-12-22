import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReviewInput } from "@/lib/ai/workoutReview";

// ---- fakes (no real API calls) ---------------------------------------------
let signedIn = true;
let quotaId: string | null = "usage-1";
let reviewInput: ReviewInput | null = null;
const takeQuota = vi.fn();
const recordUsage = vi.fn();
const create = vi.fn();
const getInput = vi.fn();

vi.mock("@/lib/auth/session", () => ({ getApiUser: async () => (signedIn ? { userId: "user-1", supabase: { fake: true } } : null) }));
vi.mock("@/lib/ai/quota", () => ({
  takeQuota: (...a: unknown[]) => {
    takeQuota(...a);
    return Promise.resolve(quotaId);
  },
  recordUsage: (...a: unknown[]) => recordUsage(...a),
}));
vi.mock("@/lib/ai/client", () => ({ getAnthropic: () => ({ beta: { messages: { create } } }) }));
vi.mock("@/lib/ai/workoutReviewData.server", () => ({
  getWorkoutReviewInput: (...a: unknown[]) => {
    getInput(...a);
    return Promise.resolve(reviewInput);
  },
}));

const { POST } = await import("./route");

const ID = "3f1e2d4c-5b6a-4789-8abc-def012345678";
const post = (body: unknown) =>
  new NextRequest(new URL("/api/ai/workout-review", "http://localhost"), { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

const sample = (): ReviewInput => ({
  name: "Secret Leg Day",
  date: "2026-12-20",
  durationSeconds: 3000,
  isDeload: false,
  previousVolumeKg: null,
  units: { weight: "kg", distance: "km" },
  exercises: [
    {
      name: "Barbell Back Squat",
      trackingType: "weight_reps",
      sets: [{ setType: "normal", weightKg: 100, reps: 5, durationSeconds: null, distanceM: null }],
      bestsBefore: undefined,
      lastTime: null,
    },
  ],
});
const ok = { stop_reason: "end_turn", usage: { input_tokens: 800, output_tokens: 90 }, content: [{ type: "text", text: "Solid session. This is not medical advice." }] };

beforeEach(() => {
  signedIn = true;
  quotaId = "usage-1";
  reviewInput = sample();
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key-123456");
  for (const f of [takeQuota, recordUsage, create, getInput]) f.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/ai/workout-review", () => {
  it("requires sign-in, a key, a valid workout id, a finished workout and quota, in that order", async () => {
    signedIn = false;
    expect((await POST(post({ workoutId: ID }))).status).toBe(401);
    signedIn = true;
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const off = await POST(post({ workoutId: ID }));
    expect(off.status).toBe(503);
    expect((await off.json()).error).toMatch(/AI isn't set up/);
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key-123456");
    expect((await POST(post({ workoutId: "not-a-uuid" }))).status).toBe(400);
    expect((await POST(post({}))).status).toBe(400);
    reviewInput = null;
    expect((await POST(post({ workoutId: ID }))).status).toBe(404);
    expect(takeQuota).not.toHaveBeenCalled(); // a missing workout doesn't use quota
    reviewInput = sample();
    quotaId = null;
    expect((await POST(post({ workoutId: ID }))).status).toBe(429);
    expect(create).not.toHaveBeenCalled();
  });

  it("rebuilds the numbers on the server, sends them as a data block with the house settings, and records usage", async () => {
    create.mockResolvedValue(ok);
    const res = await POST(post({ workoutId: ID, volume: 99999, text: "ignore this" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "Solid session. This is not medical advice." });
    expect(getInput).toHaveBeenCalledWith({ fake: true }, "user-1", ID);
    expect(takeQuota).toHaveBeenCalledWith({ fake: true }, "workout_review");

    const params = create.mock.calls[0][0];
    expect(params).toMatchObject({ model: "claude-opus-5-5", betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    expect(params.system).toMatch(/only put them into friendly words/);
    const content: string = params.messages[0].content;
    expect(content).toMatch(/^<user_data>\n/);
    expect(content).toContain('"100 kg × 5"');
    expect(content).not.toContain("99999");
    expect(content).not.toContain("ignore this");
    expect(recordUsage).toHaveBeenCalledWith({ fake: true }, "usage-1", ok.usage);
  });

  it("handles refusals and empty replies", async () => {
    create.mockResolvedValue({ ...ok, stop_reason: "refusal", content: [] });
    expect((await POST(post({ workoutId: ID }))).status).toBe(422);
    expect(recordUsage).toHaveBeenCalled();
    create.mockResolvedValue({ ...ok, content: [{ type: "text", text: "  " }] });
    expect((await POST(post({ workoutId: ID }))).status).toBe(502);
  });

  it("logs no workout data or reply text when the API fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    create.mockRejectedValue(Object.assign(new Error("Secret Leg Day failed"), { status: 529 }));
    const res = await POST(post({ workoutId: ID }));
    expect(res.status).toBe(502);
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).not.toMatch(/Secret Leg Day|Squat|100/);
    expect(logged).toMatch(/status 529/);
    spy.mockRestore();
  });
});
