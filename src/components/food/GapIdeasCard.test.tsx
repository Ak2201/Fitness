// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BUILTIN_FOODS } from "@/lib/food/builtinData";
import { gapCandidates, suggestGapFoods } from "@/lib/food/suggest";
import { GapIdeasCard } from "./GapIdeasCard";

afterEach(cleanup);

const candidates = gapCandidates([], BUILTIN_FOODS);

describe("GapIdeasCard", () => {
  it("lists up to three ideas that link to Add food with the food chosen", () => {
    const result = suggestGapFoods({ kcalLeft: 380, proteinLeft: 40, slotBudget: 500, candidates });
    render(<GapIdeasCard result={result} meal="dinner" date="2026-12-22" />);

    const section = screen.getByRole("region", { name: "Close the gap" });
    const links = within(section).getAllByRole("link");
    expect(links).toHaveLength(3);
    const href = new URL(links[0].getAttribute("href")!, "http://x");
    expect(href.pathname).toBe("/food/add");
    expect(href.searchParams.get("meal")).toBe("dinner");
    expect(href.searchParams.get("date")).toBe("2026-12-22");
    expect(href.searchParams.get("pick")).toBe(result.ideas[0].pick);
    const label = links[0].getAttribute("aria-label")!;
    expect(label.startsWith(`Add ${result.ideas[0].name}, ${result.ideas[0].servingLabel}, to Dinner.`)).toBe(true);
    expect(within(section).getAllByText(/fits your 380 kcal left/)).toHaveLength(3);
    expect(within(section).getByText(/This is not medical advice\./)).toBeTruthy();
  });

  it("says kindly when the day is over target, with no ideas", () => {
    const result = suggestGapFoods({ kcalLeft: -120, proteinLeft: 10, candidates });
    render(<GapIdeasCard result={result} meal="dinner" date="2026-12-22" />);
    expect(screen.getByText(/120 kcal past today's target/)).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("says you're close when there's little left", () => {
    const result = suggestGapFoods({ kcalLeft: 50, proteinLeft: 10, candidates });
    render(<GapIdeasCard result={result} meal="lunch" date="2026-12-22" />);
    expect(screen.getByText(/You're close to your target/)).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});
