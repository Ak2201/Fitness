import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FoodItem } from "@/lib/food/types";

// ---- fakes -----------------------------------------------------------------
let signedIn = true;
let quotaId: string | null = "usage-1";
const recordUsage = vi.fn();
const parse = vi.fn();
const streamFn = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getApiUser: async () =>
    signedIn
      ? {
          userId: "user-1",
          supabase: {
            from: () => {
              const b: Record<string, unknown> = {};
              for (const m of ["select", "ilike", "limit"]) b[m] = () => b;
              b.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
              return b;
            },
          },
        }
      : null,
}));
vi.mock("@/lib/ai/quota", () => ({ takeQuota: async () => quotaId, recordUsage: (...a: unknown[]) => recordUsage(...a) }));
vi.mock("@/lib/ai/client", () => ({ getAnthropic: () => ({ beta: { messages: { parse, stream: streamFn } } }) }));
vi.mock("@/lib/time/server", () => ({ getUserToday: async () => "2026-12-01" }));
vi.mock("@/lib/ai/coachData", () => ({
  gatherCoachData: async () => ({
    today: "2026-12-01",
    profile: { ageYears: 30, sex: "male", heightCm: 180, experience: "intermediate", displayName: null },
    plan: null,
    weight: { latestKg: 80, avg7Kg: 80, trendKgPerWeek: -0.3 },
    days: [],
    workouts: [],
    todayFoods: [],
  }),
}));
const egg: FoodItem = {
  source: "usda",
  sourceId: "1",
  name: "Egg, whole, cooked",
  brand: null,
  kind: "generic",
  note: null,
  per100g: { kcal: 155, protein: 13, carbs: 1.1, fat: 11 },
  servings: [{ label: "1 large (50 g)", grams: 50 }],
};
vi.mock("@/lib/food/providers", () => ({ cachedSearchUsda: async () => [egg], cachedSearchOff: async () => [] }));

const parseRoute = await import("../parse-food/route");
const coachRoute = await import("../coach/route");

const post = (url: string, body: unknown) =>
  new NextRequest(new URL(url, "http://localhost"), { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  signedIn = true;
  quotaId = "usage-1";
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key-123456");
  parse.mockReset();
  streamFn.mockReset();
  recordUsage.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/ai/parse-food", () => {
  const ok = {
    stop_reason: "end_turn",
    usage: { input_tokens: 900, output_tokens: 120 },
    parsed_output: { items: [{ name: "Egg", quantity: 2, unit: "", searchQuery: "egg whole cooked", estimatedGrams: 50 }] },
  };

  it("requires sign-in, a key, valid text and quota", async () => {
    signedIn = false;
    expect((await parseRoute.POST(post("/api/ai/parse-food", { text: "2 eggs" }))).status).toBe(401);
    signedIn = true;
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await parseRoute.POST(post("/api/ai/parse-food", { text: "2 eggs" }))).status).toBe(503);
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key-123456");
    expect((await parseRoute.POST(post("/api/ai/parse-food", { text: "x" }))).status).toBe(400);
    quotaId = null;
    expect((await parseRoute.POST(post("/api/ai/parse-food", { text: "2 eggs" }))).status).toBe(429);
    expect(parse).not.toHaveBeenCalled();
  });

  it("asks the model only to split the text, with fallback on, then matches foods and servings in code", async () => {
    parse.mockResolvedValue(ok);
    const res = await parseRoute.POST(post("/api/ai/parse-food", { text: "2 eggs" }));
    expect(res.status).toBe(200);
    const params = parse.mock.calls[0][0];
    expect(params).toMatchObject({
      model: "claude-opus-5-5",
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      messages: [{ role: "user", content: "2 eggs" }],
    });
    expect(params.system).toMatch(/Do not estimate calories/);
    const body = await res.json();
    expect(body.items[0]).toMatchObject({ best: { name: "Egg, whole, cooked" }, choice: { key: "s0", quantity: 2, estimated: false } });
    expect(recordUsage).toHaveBeenCalledWith(expect.anything(), "usage-1", ok.usage);
  });

  it("handles refusals and malformed model output", async () => {
    parse.mockResolvedValue({ ...ok, stop_reason: "refusal" });
    expect((await parseRoute.POST(post("/api/ai/parse-food", { text: "2 eggs" }))).status).toBe(422);
    parse.mockResolvedValue({ ...ok, parsed_output: { items: [{ name: "", quantity: -1 }] } });
    expect((await parseRoute.POST(post("/api/ai/parse-food", { text: "2 eggs" }))).status).toBe(502);
  });

  it("logs no user text when the API fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    parse.mockRejectedValue(new Error("boom"));
    const res = await parseRoute.POST(post("/api/ai/parse-food", { text: "secret salad" }));
    expect(res.status).toBe(502);
    expect(JSON.stringify(spy.mock.calls)).not.toMatch(/secret salad/);
    spy.mockRestore();
  });
});

describe("POST /api/ai/coach", () => {
  function fakeStream(chunks: string[], final: { stop_reason: string; usage: object }) {
    return {
      async *[Symbol.asyncIterator]() {
        for (const text of chunks) yield { type: "content_block_delta", delta: { type: "text_delta", text } };
      },
      finalMessage: async () => final,
    };
  }

  it("streams the reply, attaching the user's data to the latest message and caching the system prompt", async () => {
    streamFn.mockReturnValue(fakeStream(["You're ", "on track."], { stop_reason: "end_turn", usage: { input_tokens: 3000, output_tokens: 40 } }));
    const res = await coachRoute.POST(
      post("/api/ai/coach", {
        messages: [
          { role: "user", content: "hi" },
          { role: "assistant", content: "Hello!" },
          { role: "user", content: "Am I on track?" },
        ],
      }),
    );
    expect(res.headers.get("content-type")).toMatch(/text\/plain/);
    expect(await res.text()).toBe("You're on track.");

    const params = streamFn.mock.calls[0][0];
    expect(params).toMatchObject({ model: "claude-opus-5-5", fallbacks: "default", output_config: { effort: "medium" } });
    expect(params.system[0]).toMatchObject({ cache_control: { type: "ephemeral" } });
    expect(params.system[0].text).toContain("This is not medical advice.");
    expect(params.messages.slice(0, 2)).toEqual([
      { role: "user", content: "hi" },
      { role: "assistant", content: "Hello!" },
    ]);
    expect(params.messages[2].content).toMatch(/^<user_data>\n\{[\s\S]*\}\n<\/user_data>\n\nAm I on track\?$/);
    expect(recordUsage).toHaveBeenCalled();
  });

  it("explains a refusal at the end of the stream", async () => {
    streamFn.mockReturnValue(fakeStream([], { stop_reason: "refusal", usage: {} }));
    const res = await coachRoute.POST(post("/api/ai/coach", { messages: [{ role: "user", content: "?" }] }));
    expect(await res.text()).toMatch(/couldn't help/);
  });

  it("validates, rate-limits and needs a key", async () => {
    expect((await coachRoute.POST(post("/api/ai/coach", { messages: [{ role: "assistant", content: "x" }] }))).status).toBe(400);
    quotaId = null;
    expect((await coachRoute.POST(post("/api/ai/coach", { messages: [{ role: "user", content: "hi" }] }))).status).toBe(429);
    quotaId = "usage-1";
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await coachRoute.POST(post("/api/ai/coach", { messages: [{ role: "user", content: "hi" }] }))).status).toBe(503);
    expect(streamFn).not.toHaveBeenCalled();
  });
});
