// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FoodItem } from "@/lib/food/types";

const logFood = vi.fn();
const quickAdd = vi.fn();
vi.mock("../actions", () => ({
  logFood: (...a: unknown[]) => logFood(...a),
  quickAdd: (...a: unknown[]) => quickAdd(...a),
  createCustomFood: vi.fn(),
  deleteCustomFood: vi.fn(),
}));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

const { AmountPicker } = await import("./AmountPicker");
const { SearchTab } = await import("./SearchTab");
const { QuickAddTab } = await import("./QuickAddTab");

const dal: FoodItem = {
  source: "usda",
  sourceId: "2707427",
  name: "Dal",
  brand: null,
  kind: "generic",
  note: null,
  per100g: { kcal: 145, protein: 8.6, carbs: 19.2, fat: 4.3 },
  servings: [{ label: "1 cup (240 g)", grams: 240 }],
};
const maggi: FoodItem = {
  source: "off",
  sourceId: "8901058000290",
  name: "Maggi",
  brand: "Nestlé",
  kind: "branded",
  note: "as prepared",
  per100g: { kcal: 384, protein: 8.2, carbs: 59.6, fat: 12.5 },
  servings: [{ label: "1 serving (70 g)", grams: 70 }],
};

beforeEach(() => {
  logFood.mockReset().mockResolvedValue({ ok: true });
  quickAdd.mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AmountPicker", () => {
  it("starts at 1 serving, updates the preview, and logs the chosen unit and amount", async () => {
    const user = userEvent.setup();
    const onLogged = vi.fn();
    render(<AmountPicker item={dal} date="2026-12-01" meal="lunch" onBack={vi.fn()} onLogged={onLogged} />);

    expect(screen.getByRole("radio", { name: "1 cup (240 g)" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("348")).toBeTruthy(); // 1 cup = 240 g × 1.45

    await user.clear(screen.getByLabelText("How many"));
    await user.type(screen.getByLabelText("How many"), "1.5");
    expect(screen.getByText("522")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Add to Lunch" }));
    await waitFor(() => expect(onLogged).toHaveBeenCalled());
    expect(logFood.mock.calls[0][0]).toMatchObject({
      date: "2026-12-01",
      meal: "lunch",
      source: "usda",
      sourceId: "2707427",
      quantity: 1.5,
      unit: { label: "1 cup (240 g)", gramsPerUnit: 240 },
    });
  });

  it("switching to grams resets the amount to 100", () => {
    render(<AmountPicker item={dal} date="2026-12-01" meal="lunch" onBack={vi.fn()} onLogged={vi.fn()} />);
    fireEvent.click(screen.getByRole("radio", { name: "grams" }));
    expect((screen.getByLabelText("Grams") as HTMLInputElement).value).toBe("100");
    expect(screen.getByText("145")).toBeTruthy();
  });

  it("shows the source, note and a link to it", () => {
    render(<AmountPicker item={maggi} date="2026-12-01" meal="evening_snack" onBack={vi.fn()} onLogged={vi.fn()} />);
    expect(screen.getByText("Open Food Facts")).toBeTruthy();
    expect(screen.getByText("· as prepared")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Source/ }).getAttribute("href")).toBe("https://world.openfoodfacts.org/product/8901058000290");
  });

  it("starts from the last amount for recent foods", () => {
    render(<AmountPicker item={dal} initial={{ unitLabel: "g", quantity: 180 }} date="2026-12-01" meal="dinner" onBack={vi.fn()} onLogged={vi.fn()} />);
    expect((screen.getByLabelText("Grams") as HTMLInputElement).value).toBe("180");
    expect(screen.getByRole("radio", { name: "grams" }).getAttribute("aria-checked")).toBe("true");
  });

  it("shows a server error and stays open", async () => {
    logFood.mockResolvedValue({ ok: false, error: "Please check the highlighted fields.", fieldErrors: { quantity: "That's more than 10,000 kcal in one entry" } });
    const onLogged = vi.fn();
    render(<AmountPicker item={dal} date="2026-12-01" meal="lunch" onBack={vi.fn()} onLogged={onLogged} />);
    fireEvent.click(screen.getByRole("button", { name: "Add to Lunch" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/10,000 kcal/));
    expect(onLogged).not.toHaveBeenCalled();
  });
});

describe("SearchTab", () => {
  it("searches after typing, labels sources, warns about a missing source, and loads USDA servings on select", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.startsWith("/api/foods/search")) {
        return new Response(JSON.stringify({ items: [dal, maggi], unavailable: ["off"] }), { status: 200 });
      }
      return new Response(JSON.stringify({ item: { ...dal, servings: [...dal.servings, { label: "1 tbsp (15 g)", grams: 15 }] } }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<SearchTab onSelect={onSelect} />);

    await user.type(screen.getByLabelText("Search foods"), "dal");
    await waitFor(() => expect(screen.getByText("Dal")).toBeTruthy(), { timeout: 2000 });
    expect(fetchMock.mock.calls[0][0]).toBe("/api/foods/search?q=dal");
    expect(screen.getByText("USDA")).toBeTruthy();
    expect(screen.getAllByText("Open Food Facts").length).toBeGreaterThan(0);
    expect(screen.getByText(/didn't respond/)).toBeTruthy();
    expect(screen.getByText(/145 kcal \/ 100 g/)).toBeTruthy();

    await user.click(screen.getByText("Dal"));
    await waitFor(() => expect(onSelect).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/foods/usda/2707427");
    expect(onSelect.mock.calls[0][0].servings).toHaveLength(2);
  });

  it("doesn't search for a single letter", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<SearchTab onSelect={vi.fn()} />);
    await user.type(screen.getByLabelText("Search foods"), "d");
    await new Promise((r) => setTimeout(r, 450));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("QuickAddTab", () => {
  it("sends calories and optional macros", async () => {
    const user = userEvent.setup();
    const onLogged = vi.fn();
    render(<QuickAddTab date="2026-12-01" meal="evening_snack" onLogged={onLogged} />);
    await user.type(screen.getByLabelText(/Name/), "Chai");
    await user.type(screen.getByLabelText("Calories"), "90");
    await user.type(screen.getByLabelText("protein"), "3");
    await user.click(screen.getByRole("button", { name: "Add to Evening snack" }));
    await waitFor(() => expect(onLogged).toHaveBeenCalled());
    expect(quickAdd.mock.calls[0][0]).toEqual({ date: "2026-12-01", meal: "evening_snack", name: "Chai", kcal: 90, protein: 3, carbs: undefined, fat: undefined });
  });

  it("shows the calories error from the server", async () => {
    quickAdd.mockResolvedValue({ ok: false, error: "Please check the highlighted fields.", fieldErrors: { kcal: "Enter calories" } });
    render(<QuickAddTab date="2026-12-01" meal="evening_snack" onLogged={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add to Evening snack" }));
    await waitFor(() => expect(screen.getByText("Enter calories")).toBeTruthy());
  });
});
