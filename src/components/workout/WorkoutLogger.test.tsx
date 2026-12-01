// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LoggerExercise } from "@/lib/workouts/viewModel";

const saveSet = vi.fn();
const deleteSet = vi.fn();
const finishWorkout = vi.fn();
const discardWorkout = vi.fn();
vi.mock("@/app/(app)/workout/actions", () => ({
  saveSet: (...a: unknown[]) => saveSet(...a),
  deleteSet: (...a: unknown[]) => deleteSet(...a),
  finishWorkout: (...a: unknown[]) => finishWorkout(...a),
  discardWorkout: (...a: unknown[]) => discardWorkout(...a),
}));

const { WorkoutLogger } = await import("./WorkoutLogger");

const WORKOUT = "22222222-2222-4222-8222-222222222222";
const bench: LoggerExercise = {
  slug: "barbell-bench-press",
  name: "Barbell Bench Press",
  position: 1,
  targetSets: 3,
  repMin: 6,
  repMax: 8,
  restSeconds: 150,
  suggestion: { weightKg: 82.5, reason: "increase" },
  incrementKg: 2.5,
  lastTime: { date: "2026-11-23", sets: [{ weightKg: 80, reps: 8 }, { weightKg: 80, reps: 8 }, { weightKg: 80, reps: 8 }] },
  saved: [],
};

beforeEach(() => {
  saveSet.mockReset().mockResolvedValue({ ok: true, id: "set-1" });
  finishWorkout.mockReset();
});
afterEach(cleanup);

describe("WorkoutLogger", () => {
  it("shows today's target, last time and the suggestion, with weights pre-filled", () => {
    render(<WorkoutLogger workoutId={WORKOUT} isDeload={false} exercises={[bench]} />);
    expect(screen.getByText("Target 3 × 6–8 · rest 2:30")).toBeTruthy();
    expect(screen.getByText(/80×8, 80×8, 80×8/)).toBeTruthy();
    expect(screen.getByText(/23 Nov/)).toBeTruthy();
    expect(screen.getByText(/Try 82.5 kg: \+2.5 kg because you hit 8 reps on every set/)).toBeTruthy();
    expect((screen.getByLabelText("Barbell Bench Press set 1 weight in kg") as HTMLInputElement).value).toBe("82.5");
    expect(screen.getByText("0/3 sets")).toBeTruthy();
  });

  it("saves a set on ✓, starts the rest timer and carries the weight forward", async () => {
    const user = userEvent.setup();
    render(<WorkoutLogger workoutId={WORKOUT} isDeload={false} exercises={[bench]} />);

    const w1 = screen.getByLabelText("Barbell Bench Press set 1 weight in kg");
    await user.clear(w1);
    await user.type(w1, "85");
    await user.type(screen.getByLabelText("Barbell Bench Press set 1 reps"), "7");
    await user.selectOptions(screen.getByLabelText("Barbell Bench Press set 1 RPE (optional)"), "8.5");
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));

    await waitFor(() => expect(screen.getByRole("timer").textContent).toMatch(/Rest 2:(30|29)/));
    expect(saveSet).toHaveBeenCalledWith({
      workoutId: WORKOUT,
      exerciseSlug: "barbell-bench-press",
      position: 1,
      setNumber: 1,
      weightKg: 85,
      reps: 7,
      rpe: 8.5,
      isWarmup: false,
      targetRepMin: 6,
      targetRepMax: 8,
    });
    expect(screen.getByRole("button", { name: "Barbell Bench Press set 1 saved" })).toBeTruthy();
    expect((screen.getByLabelText("Barbell Bench Press set 2 weight in kg") as HTMLInputElement).value).toBe("85");
    expect(screen.getByText("1/3 sets")).toBeTruthy();
  });

  it("can't save without reps, and shows server errors on the set", async () => {
    saveSet.mockResolvedValue({ ok: false, error: "Couldn't save that. Please try again." });
    const user = userEvent.setup();
    render(<WorkoutLogger workoutId={WORKOUT} isDeload={false} exercises={[bench]} />);
    const save = screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await user.type(screen.getByLabelText("Barbell Bench Press set 1 reps"), "8");
    await user.click(save);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/Couldn't save/));
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("adds an extra set", async () => {
    const user = userEvent.setup();
    render(<WorkoutLogger workoutId={WORKOUT} isDeload={false} exercises={[bench]} />);
    await user.click(screen.getByRole("button", { name: /Add set/ }));
    expect(screen.getByLabelText("Barbell Bench Press set 4 reps")).toBeTruthy();
  });

  it("explains deload weeks and first-time exercises", () => {
    render(
      <WorkoutLogger
        workoutId={WORKOUT}
        isDeload
        exercises={[{ ...bench, lastTime: null, suggestion: { weightKg: null, reason: "first_time" } }]}
      />,
    );
    expect(screen.getByText("Deload week")).toBeTruthy();
    expect(screen.getByText("nothing yet")).toBeTruthy();
    expect(screen.getByText(/First time: pick a weight you could lift about 10 times/)).toBeTruthy();
  });

  it("discards after an in-page confirmation (no browser pop-up)", async () => {
    discardWorkout.mockReset().mockResolvedValue(undefined); // success redirects
    const confirmSpy = vi.spyOn(window, "confirm");
    const user = userEvent.setup();
    render(<WorkoutLogger workoutId={WORKOUT} isDeload={false} exercises={[bench]} />);

    await user.click(screen.getByRole("button", { name: "Discard workout" }));
    expect(screen.getByRole("alertdialog").textContent).toMatch(/can't be undone/);
    await user.click(screen.getByRole("button", { name: "Keep workout" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(discardWorkout).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Discard workout" }));
    await user.click(screen.getByRole("button", { name: "Yes, discard" }));
    await waitFor(() => expect(discardWorkout).toHaveBeenCalledWith({ id: WORKOUT }));
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("shows a discard error and closes the confirmation", async () => {
    discardWorkout.mockReset().mockResolvedValue({ ok: false, error: "Couldn't save that. Please try again." });
    const user = userEvent.setup();
    render(<WorkoutLogger workoutId={WORKOUT} isDeload={false} exercises={[bench]} />);
    await user.click(screen.getByRole("button", { name: "Discard workout" }));
    await user.click(screen.getByRole("button", { name: "Yes, discard" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/Couldn't save/));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("shows the finish error from the server", async () => {
    finishWorkout.mockResolvedValue({ ok: false, error: "Log at least one set, or discard this workout." });
    const user = userEvent.setup();
    render(<WorkoutLogger workoutId={WORKOUT} isDeload={false} exercises={[bench]} />);
    await user.click(screen.getByRole("button", { name: "Finish workout" }));
    await waitFor(() => expect(screen.getByText(/Log at least one set/)).toBeTruthy());
  });
});
