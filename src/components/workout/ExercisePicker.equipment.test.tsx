// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markUnavailable } from "@/lib/training/equipment";

vi.mock("@/app/(app)/workout/actions", () => ({ createCustomExercise: vi.fn() }));
vi.mock("@/app/(app)/workout/exercises/actions", () => ({ updateCustomExercise: vi.fn() }));

const { ExercisePicker } = await import("./ExercisePicker");

const rows = [
  { slug: "leg-press", name: "Leg Press", primaryMuscle: "quads", equipment: "machine" },
  { slug: "goblet-squat", name: "Goblet Squat", primaryMuscle: "quads", equipment: "dumbbell" },
  { slug: "custom-1", name: "My Sled Push", primaryMuscle: "quads", equipment: "machine", custom: true },
];

afterEach(cleanup);

const names = () =>
  within(screen.getByRole("dialog"))
    .queryAllByRole("button", { pressed: undefined })
    .map((b) => b.textContent ?? "")
    .filter((t) => /Leg Press|Goblet Squat|My Sled Push/.test(t));

describe("ExercisePicker: Only what I have (Phase 19)", () => {
  it("replace mode hides what you can't do by default, and the chip shows everything again", () => {
    const library = markUnavailable(rows, ["dumbbell"]);
    render(<ExercisePicker open onClose={vi.fn()} title="Replace exercise" exercises={library} exclude={new Set()} onPick={vi.fn()} equipmentFilter />);
    const chip = screen.getByRole("button", { name: "Only what I have" });
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    expect(names().some((t) => t.includes("Leg Press"))).toBe(false);
    expect(names().some((t) => t.includes("Goblet Squat"))).toBe(true);
    expect(names().some((t) => t.includes("My Sled Push"))).toBe(true); // your own exercises always show
    fireEvent.click(chip);
    expect(chip.getAttribute("aria-pressed")).toBe("false");
    const legPress = within(screen.getByRole("dialog")).getByRole("button", { name: /Leg Press/ });
    expect(within(legPress).getByText("Needs equipment")).toBeTruthy();
  });

  it("when nothing is left, offers to show all equipment", () => {
    const library = markUnavailable(rows.slice(0, 1), []);
    render(<ExercisePicker open onClose={vi.fn()} title="Replace exercise" exercises={library} exclude={new Set()} onPick={vi.fn()} equipmentFilter />);
    fireEvent.click(screen.getByRole("button", { name: "Show all equipment" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: /Leg Press/ })).toBeTruthy();
  });

  it("no chip when everything is available, or outside replace mode", () => {
    render(<ExercisePicker open onClose={vi.fn()} title="Replace exercise" exercises={rows} exclude={new Set()} onPick={vi.fn()} equipmentFilter />);
    expect(screen.queryByRole("button", { name: "Only what I have" })).toBeNull();
    cleanup();
    render(<ExercisePicker open onClose={vi.fn()} title="Add exercise" exercises={markUnavailable(rows, [])} exclude={new Set()} onPick={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Only what I have" })).toBeNull();
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: /Leg Press/ })).toBeTruthy();
  });
});
