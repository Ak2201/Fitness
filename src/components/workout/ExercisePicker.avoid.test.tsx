// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { markAvoided } from "@/lib/training/avoid";

vi.mock("@/app/(app)/workout/actions", () => ({ createCustomExercise: vi.fn() }));
vi.mock("@/app/(app)/workout/exercises/actions", () => ({ updateCustomExercise: vi.fn() }));

const { ExercisePicker } = await import("./ExercisePicker");

const library = markAvoided(
  [
    { slug: "barbell-back-squat", name: "Barbell Back Squat", primaryMuscle: "quads", equipment: "barbell" },
    { slug: "leg-press", name: "Leg Press", primaryMuscle: "quads", equipment: "machine" },
  ],
  ["barbell-back-squat"],
);

afterEach(cleanup);

describe("ExercisePicker with an avoid list (Phase 16)", () => {
  it("marks avoided exercises with a badge but still lets you pick them", () => {
    const onPick = vi.fn();
    render(<ExercisePicker open onClose={vi.fn()} title="Replace exercise" exercises={library} exclude={new Set()} onPick={onPick} />);
    const dialog = screen.getByRole("dialog");
    const squat = within(dialog).getByRole("button", { name: /Barbell Back Squat/ });
    expect(within(squat).getByText("Avoided")).toBeTruthy();
    expect(within(within(dialog).getByRole("button", { name: /Leg Press/ })).queryByText("Avoided")).toBeNull();
    fireEvent.click(squat);
    expect(onPick).toHaveBeenCalledWith("barbell-back-squat");
  });
});
