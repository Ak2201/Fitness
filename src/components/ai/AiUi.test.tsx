// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MatchedItem } from "@/lib/ai/parseFood";

const logFood = vi.fn();
const applyAdjustment = vi.fn();
const dismissAdjustment = vi.fn();
vi.mock("@/app/(app)/food/actions", () => ({ logFood: (...a: unknown[]) => logFood(...a) }));
vi.mock("@/app/(app)/progress/adjustActions", () => ({
  getWeeklyCheck: vi.fn(),
  applyAdjustment: (...a: unknown[]) => applyAdjustment(...a),
  dismissAdjustment: (...a: unknown[]) => dismissAdjustment(...a),
}));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

const { TypeFoodTab } = await import("@/app/(app)/food/add/TypeFoodTab");
const { AdjustmentCard } = await import("./AdjustmentCard");
const { CoachChat } = await import("./CoachChat");

const egg = {
  source: "usda" as const,
  sourceId: "1",
  name: "Egg, whole, cooked",
  brand: null,
  kind: "generic" as const,
  note: null,
  per100g: { kcal: 155, protein: 13, carbs: 1.1, fat: 11 },
  servings: [{ label: "1 large (50 g)", grams: 50 }],
};
const roti = { ...egg, source: "custom" as const, sourceId: "c1", name: "Roti", per100g: null, servings: [{ label: "1 piece", grams: null, nutrition: { kcal: 120, protein: 3, carbs: 18, fat: 3.5 } }] };
const items: MatchedItem[] = [
  { parsed: { name: "eggs", quantity: 2, unit: "", searchQuery: "egg", estimatedGrams: 50 }, best: egg, alternatives: [], choice: { key: "s0", quantity: 2, estimated: false } },
  { parsed: { name: "roti", quantity: 1, unit: "piece", searchQuery: "chapati", estimatedGrams: 40 }, best: roti, alternatives: [], choice: { key: "s0", quantity: 1, estimated: false } },
  { parsed: { name: "unicorn", quantity: 1, unit: "", searchQuery: "unicorn", estimatedGrams: null }, best: null, alternatives: [], choice: null },
];

beforeEach(() => {
  logFood.mockReset().mockResolvedValue({ ok: true });
  applyAdjustment.mockReset();
  dismissAdjustment.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TypeFoodTab", () => {
  it("reads the text, shows editable matches with calories, and logs only after confirming", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ items }), { status: 200 })));
    const onLogged = vi.fn();
    const user = userEvent.setup();
    render(<TypeFoodTab date="2026-12-01" meal="breakfast" onLogged={onLogged} />);
    expect(screen.getByText(/sent to Anthropic's API/)).toBeTruthy();

    await user.type(screen.getByLabelText("What did you eat?"), "2 eggs, 1 roti, a unicorn");
    await user.click(screen.getByRole("button", { name: /Read it/ }));
    await waitFor(() => expect(screen.getByText("“2 eggs”")).toBeTruthy());
    expect(logFood).not.toHaveBeenCalled(); // nothing saved yet
    expect(screen.getByText("155 kcal")).toBeTruthy(); // 2 × 50 g eggs
    expect(screen.getByText("120 kcal")).toBeTruthy();
    expect(screen.getByText(/No match found/)).toBeTruthy();

    await user.clear(screen.getByLabelText("Amount for 1 piece roti"));
    await user.type(screen.getByLabelText("Amount for 1 piece roti"), "2");
    expect(screen.getByText("240 kcal")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Log 2 items to Breakfast" }));
    await waitFor(() => expect(onLogged).toHaveBeenCalled());
    expect(logFood).toHaveBeenCalledTimes(2);
    expect(logFood.mock.calls[1][0]).toMatchObject({ source: "custom", sourceId: "c1", quantity: 2, unit: { label: "1 piece", gramsPerUnit: null } });
  });

  it("shows the server's error (e.g. AI not set up)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "AI isn't set up yet." }), { status: 503 })));
    render(<TypeFoodTab date="2026-12-01" meal="lunch" onLogged={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("What did you eat?"), { target: { value: "dal" } });
    fireEvent.click(screen.getByRole("button", { name: /Read it/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/AI isn't set up/));
  });
});

describe("AdjustmentCard", () => {
  const suggestion = {
    id: "11111111-1111-4111-8111-111111111111",
    deltaKcal: -150,
    reason: "losing_too_slowly" as const,
    observedKgPerWeek: 0,
    plannedKgPerWeek: -0.5,
    currentTarget: 2209,
    newTarget: 2059,
    explanation: "Your weight has held steady for four weeks.",
    status: "suggested",
  };

  it("shows the suggestion with numbers and applies it", async () => {
    applyAdjustment.mockResolvedValue({ ok: true, planId: "plan-2" });
    render(<AdjustmentCard load={async () => suggestion} />);
    await waitFor(() => expect(screen.getByText(/held steady/)).toBeTruthy());
    expect(screen.getByText(/Trend 0.00 kg\/week · plan −0.50 kg\/week/)).toBeTruthy();
    expect(screen.getByText("2,059 kcal")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(screen.getByRole("link", { name: /updated plan/ }).getAttribute("href")).toBe("/plan/plan-2"));
  });

  it("on Today, stays hidden when there's nothing to act on", async () => {
    const { container } = render(<AdjustmentCard actionableOnly load={async () => ({ ...suggestion, deltaKcal: 0, reason: "on_track", status: "dismissed" })} />);
    await new Promise((r) => setTimeout(r, 10));
    expect(container.textContent).toBe("");
  });
});

describe("CoachChat", () => {
  it("streams the reply into the conversation", async () => {
    const enc = new TextEncoder();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const body = new ReadableStream({
          start(c) {
            c.enqueue(enc.encode("You're down "));
            c.enqueue(enc.encode("0.3 kg/week."));
            c.close();
          },
        });
        return new Response(body, { status: 200 });
      }),
    );
    Element.prototype.scrollIntoView = vi.fn();
    render(<CoachChat enabled />);
    expect(screen.getByText(/This is not medical advice/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Am I on track this week?" }));
    await waitFor(() => expect(screen.getByText("You're down 0.3 kg/week.")).toBeTruthy());
    const sent = JSON.parse((vi.mocked(fetch).mock.calls[0][1] as RequestInit).body as string);
    expect(sent).toEqual({ messages: [{ role: "user", content: "Am I on track this week?" }] });
  });

  it("shows rate-limit errors and the disabled state", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "You've reached the coach's message limit for now." }), { status: 429 })));
    const user = userEvent.setup();
    render(<CoachChat enabled />);
    await user.type(screen.getByLabelText("Message the coach"), "hi{Enter}");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/message limit/));
    cleanup();
    render(<CoachChat enabled={false} />);
    expect(screen.getByText(/AI isn't set up yet/)).toBeTruthy();
  });
});
