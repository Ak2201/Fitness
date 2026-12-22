// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PlateauHint as Hint } from "@/lib/training/plateau";
import { PLATEAU_DISMISS_KEY } from "@/lib/training/plateauDismiss";
import { PlateauHint, PlateauHintsProvider } from "./PlateauHint";

const hint: Hint = {
  slug: "barbell-back-squat",
  stalledSessions: 4,
  weeks: 3,
  tip: { kind: "rep_range", text: "Try a different rep range for 3–4 weeks." },
  alternatives: [
    { slug: "leg-press", name: "Leg press" },
    { slug: "hack-squat", name: "Hack squat" },
  ],
};
const show = (slug = "barbell-back-squat") =>
  render(
    <PlateauHintsProvider hints={{ [hint.slug]: hint }}>
      <PlateauHint slug={slug} />
    </PlateauHintsProvider>,
  );

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("PlateauHint", () => {
  it("shows a quiet line that opens to the tip, alternatives and the disclaimer", () => {
    show();
    const toggle = screen.getByRole("button", { name: /Same best for 4 sessions \(3 weeks\)/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(/different rep range/)).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/different rep range/)).toBeTruthy();
    expect(screen.getByText(/Leg press, Hack squat/)).toBeTruthy();
    expect(screen.getByText("This is not medical advice.")).toBeTruthy();
  });

  it("renders nothing for an exercise without a hint", () => {
    show("leg-press");
    expect(screen.queryByTestId("plateau-hint")).toBeNull();
  });

  it("'Not now' hides it for two weeks, storing only the slug and an expiry", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Hide this tip for 2 weeks" }));
    expect(screen.queryByTestId("plateau-hint")).toBeNull();
    const stored = JSON.parse(window.localStorage.getItem(PLATEAU_DISMISS_KEY)!);
    expect(Object.keys(stored)).toEqual(["barbell-back-squat"]);
    expect(stored["barbell-back-squat"]).toBeGreaterThan(Date.now() + 13 * 86_400_000);
    cleanup();
    show();
    expect(screen.queryByTestId("plateau-hint")).toBeNull();
  });

  it("notes a plan exercise kept on the avoid list, even without a plateau and after 'Not now'", () => {
    render(
      <PlateauHintsProvider hints={{ [hint.slug]: hint }} avoided={["leg-press", "barbell-back-squat"]}>
        <PlateauHint slug="leg-press" />
      </PlateauHintsProvider>,
    );
    expect(screen.getByTestId("avoid-list-note").textContent).toMatch(/On your avoid list/);
    expect(screen.queryByTestId("plateau-hint")).toBeNull();
    cleanup();
    show();
    expect(screen.queryByTestId("avoid-list-note")).toBeNull();
  });
});
