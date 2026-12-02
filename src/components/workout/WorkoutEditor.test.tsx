// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_BESTS } from "@/lib/workouts/records";
import type { LoggerExercise, SavedSet } from "@/lib/workouts/viewModel";

const saveSet = vi.fn();
const deleteSet = vi.fn();
const replaceExercise = vi.fn();
const addExercise = vi.fn();
const setSuperset = vi.fn();
const updateWorkoutDetails = vi.fn();
const deleteWorkout = vi.fn();
vi.mock("@/app/(app)/workout/actions", () => ({
  saveSet: (...a: unknown[]) => saveSet(...a),
  deleteSet: (...a: unknown[]) => deleteSet(...a),
  addExercise: (...a: unknown[]) => addExercise(...a),
  replaceExercise: (...a: unknown[]) => replaceExercise(...a),
  moveExercise: vi.fn(),
  removeExercise: vi.fn(),
  setSuperset: (...a: unknown[]) => setSuperset(...a),
  setRestTime: vi.fn(),
  updateExerciseNote: vi.fn(),
  createCustomExercise: vi.fn(),
}));
vi.mock("@/app/(app)/workout/history/actions", () => ({
  updateWorkoutDetails: (...a: unknown[]) => updateWorkoutDetails(...a),
  deleteWorkout: (...a: unknown[]) => deleteWorkout(...a),
}));
const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const { WorkoutEditor } = await import("./WorkoutEditor");

const WORKOUT = "22222222-2222-4222-8222-222222222222";
const saved = (n: number, weight: number, reps: number, extra: Partial<SavedSet> = {}): SavedSet => ({
  id: `set-${n}`,
  exercise_slug: "barbell-bench-press",
  set_number: n,
  weight_kg: weight,
  reps,
  duration_seconds: null,
  distance_m: null,
  rpe: null,
  set_type: "normal",
  ...extra,
});
const bench: LoggerExercise = {
  id: "we-1",
  slug: "barbell-bench-press",
  name: "Barbell Bench Press",
  equipment: "barbell",
  trackingType: "weight_reps",
  position: 1,
  targetSets: 4,
  repMin: 6,
  repMax: 10,
  restSeconds: 150,
  supersetGroup: null,
  notes: null,
  targets: [1, 2, 3, 4].map((n) => ({ setNumber: n, weightKg: 60, reps: 8 })),
  reason: "add_reps",
  explanation: "↑ +1 rep: aim for 8, 8, 8 at 60 kg.",
  previous: [],
  lastDate: null,
  bests: { ...EMPTY_BESTS, heaviestKg: 100, bestE1RM: 120, bestSetVolume: 900 },
  saved: [saved(1, 60, 8, { set_type: "warmup", id: "set-w" }), saved(2, 60, 8), saved(3, 60, 7)],
};
const details = { name: "Push", notes: "", date: "2027-01-20", startTime: "09:00", durationMinutes: 65, today: "2027-01-26" };

const renderEditor = (exercises: LoggerExercise[] = [bench]) => render(<WorkoutEditor workoutId={WORKOUT} details={details} exercises={exercises} />);

beforeEach(() => {
  saveSet.mockReset().mockResolvedValue({ ok: true, id: "set-x" });
  deleteSet.mockReset().mockResolvedValue({ ok: true });
  replaceExercise.mockReset().mockResolvedValue({ ok: true });
  updateWorkoutDetails.mockReset().mockResolvedValue({ ok: true, id: WORKOUT });
  deleteWorkout.mockReset().mockResolvedValue(undefined);
  push.mockReset();
  refresh.mockReset();
});
afterEach(cleanup);

describe("WorkoutEditor", () => {
  it("shows only the logged sets (no unlogged planned rows), the details and no live-only parts", () => {
    renderEditor();
    expect(screen.getByRole("heading", { name: "Edit workout" })).toBeTruthy();
    expect(screen.getByLabelText("Title")).toHaveProperty("value", "Push");
    expect(screen.getByLabelText("Date")).toHaveProperty("value", "2027-01-20");
    expect(screen.getByLabelText("Date")).toHaveProperty("max", "2027-01-26");
    expect(screen.getByLabelText("Start time")).toHaveProperty("value", "09:00");
    expect(screen.getByLabelText("Duration hours")).toHaveProperty("value", "1");
    expect(screen.getByLabelText("Duration minutes")).toHaveProperty("value", "5");
    // Warm-up + 2 working sets logged; the 4th planned set wasn't, so it isn't shown.
    expect(screen.getByLabelText("Barbell Bench Press set W weight in kg")).toBeTruthy();
    expect(screen.getByLabelText("Barbell Bench Press set 2 reps")).toHaveProperty("value", "7");
    expect(screen.queryByLabelText("Barbell Bench Press set 3 reps")).toBeNull();
    // No progression hint, no finish button, no offline banner.
    expect(screen.queryByText(/aim for/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Finish" })).toBeNull();
    expect(screen.getByText("1:05:00")).toBeTruthy();
  });

  it("Save stores changed sets straight away (no queue), then the details, then shows the summary", async () => {
    const user = userEvent.setup();
    renderEditor();
    const reps = screen.getByLabelText("Barbell Bench Press set 2 reps");
    await user.clear(reps);
    await user.type(reps, "9");
    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "Push (heavy)");
    await user.clear(screen.getByLabelText("Duration minutes"));
    await user.type(screen.getByLabelText("Duration minutes"), "20");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith(`/workout/history/${WORKOUT}`));
    expect(saveSet).toHaveBeenCalledTimes(1);
    expect(saveSet.mock.calls[0][0]).toMatchObject({ workoutId: WORKOUT, exerciseSlug: "barbell-bench-press", setNumber: 3, weightKg: 60, reps: 9, setType: "normal" });
    expect(updateWorkoutDetails).toHaveBeenCalledWith({ workoutId: WORKOUT, name: "Push (heavy)", notes: "", date: "2027-01-20", startTime: "09:00", durationMinutes: 80 });
    expect(saveSet.mock.invocationCallOrder[0]).toBeLessThan(updateWorkoutDetails.mock.invocationCallOrder[0]);
  });

  it("changing a set's type marks it changed and Save stores it", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole("button", { name: /Barbell Bench Press set 2: Normal\. Change set type/ }));
    await user.click(screen.getByRole("button", { name: /Failure/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(updateWorkoutDetails).toHaveBeenCalled());
    expect(saveSet.mock.calls[0][0]).toMatchObject({ setNumber: 3, setType: "failure", reps: 7 });
  });

  it("stops before the details when a changed set can't be saved", async () => {
    const user = userEvent.setup();
    saveSet.mockResolvedValue({ ok: false, error: "Couldn't save that. Please try again." });
    renderEditor();
    const reps = screen.getByLabelText("Barbell Bench Press set 1 reps");
    await user.clear(reps);
    await user.type(reps, "10");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Some sets couldn't be saved/)).toBeTruthy();
    expect(updateWorkoutDetails).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows the server's field errors (e.g. a future date) and stays in edit mode", async () => {
    const user = userEvent.setup();
    updateWorkoutDetails.mockResolvedValue({ ok: false, error: "That date is in the future", fieldErrors: { date: "That date is in the future" } });
    renderEditor();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findAllByText("That date is in the future")).not.toHaveLength(0);
    expect(push).not.toHaveBeenCalled();
  });

  it("deleting a set removes it on the server", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole("button", { name: /Barbell Bench Press set 2: Normal\. Change set type/ }));
    await user.click(screen.getByRole("button", { name: "Remove set" }));
    await waitFor(() => expect(deleteSet).toHaveBeenCalledWith({ id: "set-3" }));
  });

  it("replace is offered even with logged sets (they move to the new exercise)", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole("button", { name: "Barbell Bench Press options" }));
    expect(screen.getByRole("button", { name: /Replace exercise/ })).toHaveProperty("disabled", false);
  });

  it("asks before deleting the workout", async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole("button", { name: /Delete workout/ }));
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(deleteWorkout).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Yes, delete" }));
    await waitFor(() => expect(deleteWorkout).toHaveBeenCalledWith({ id: WORKOUT }));
  });

  it("adds several picked exercises at once, as a superset", async () => {
    addExercise.mockReset().mockResolvedValueOnce({ ok: true, id: "we-8" }).mockResolvedValueOnce({ ok: true, id: "we-9" });
    setSuperset.mockReset().mockResolvedValue({ ok: true });
    const user = userEvent.setup();
    const library = [
      { slug: "pull-up", name: "Pull-Up", primaryMuscle: "lats", equipment: "bodyweight" },
      { slug: "cable-row", name: "Cable Row", primaryMuscle: "lats", equipment: "cable" },
    ];
    render(<WorkoutEditor workoutId={WORKOUT} details={details} exercises={[bench]} library={library} />);
    await user.click(screen.getByRole("button", { name: /Add exercise/ }));
    const sheet = within(screen.getByRole("dialog"));
    await user.click(sheet.getByRole("button", { name: /Pull-Up/ }));
    await user.click(sheet.getByRole("button", { name: /Cable Row/ }));
    await user.click(sheet.getByRole("button", { name: /Superset/ }));
    await waitFor(() => expect(setSuperset).toHaveBeenCalledWith({ id: "we-8", join: true }));
    expect(addExercise.mock.calls.map((c) => (c[0] as { exerciseSlug: string }).exerciseSlug)).toEqual(["pull-up", "cable-row"]);
  });
});
