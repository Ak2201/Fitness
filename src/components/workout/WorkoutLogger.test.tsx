// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LoggerExercise } from "@/lib/workouts/viewModel";

const saveSet = vi.fn();
const deleteSet = vi.fn();
const finishWorkout = vi.fn();
const discardWorkout = vi.fn();
const addExercise = vi.fn();
vi.mock("@/app/(app)/workout/actions", () => ({
  saveSet: (...a: unknown[]) => saveSet(...a),
  deleteSet: (...a: unknown[]) => deleteSet(...a),
  finishWorkout: (...a: unknown[]) => finishWorkout(...a),
  discardWorkout: (...a: unknown[]) => discardWorkout(...a),
  addExercise: (...a: unknown[]) => addExercise(...a),
  replaceExercise: vi.fn(),
  moveExercise: vi.fn(),
  removeExercise: vi.fn(),
  setSuperset: vi.fn(),
  setRestTime: vi.fn(),
  updateExerciseNote: vi.fn(),
  createCustomExercise: vi.fn(),
}));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const { WorkoutLogger } = await import("./WorkoutLogger");
const store = await import("@/lib/offline/store");

const WORKOUT = "22222222-2222-4222-8222-222222222222";
const bench: LoggerExercise = {
  id: "we-1",
  slug: "barbell-bench-press",
  name: "Barbell Bench Press",
  equipment: "barbell",
  position: 1,
  targetSets: 3,
  repMin: 6,
  repMax: 10,
  restSeconds: 150,
  supersetGroup: null,
  notes: null,
  targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 10, reps: 9 })),
  reason: "add_reps",
  explanation: "↑ +1 rep: aim for 9, 9, 9 at 10 kg (last time 8, 8, 8).",
  previous: [
    { weightKg: 10, reps: 8 },
    { weightKg: 10, reps: 8 },
    { weightKg: 10, reps: 8 },
  ],
  lastDate: "2026-11-30",
  bests: { heaviestKg: 10, bestE1RM: 12.7, bestSetVolume: 80 },
  saved: [],
};
const curl: LoggerExercise = {
  ...bench,
  id: "we-2",
  slug: "dumbbell-curl",
  name: "Dumbbell Curl",
  equipment: "dumbbell",
  position: 2,
  targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: null, reps: 15 })),
  reason: "first_time",
  explanation: "First time: pick a weight you could lift about 17 times, and stop at 15.",
  previous: [],
  lastDate: null,
  bests: null,
};

const renderLogger = (exercises: LoggerExercise[], extra: Partial<Parameters<typeof WorkoutLogger>[0]> = {}) =>
  render(<WorkoutLogger workoutId={WORKOUT} name="Upper A" isDeload={false} exercises={exercises} {...extra} />);

beforeEach(async () => {
  await store.clearQueue();
  saveSet.mockReset().mockResolvedValue({ ok: true, id: "set-1" });
  finishWorkout.mockReset();
  discardWorkout.mockReset();
  deleteSet.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("WorkoutLogger", () => {
  it("shows each set's target, the previous column and why the target changed", () => {
    renderLogger([bench]);
    expect(screen.getByText(/↑ \+1 rep: aim for 9, 9, 9 at 10 kg/)).toBeTruthy();
    expect(screen.getAllByText("10 × 8")).toHaveLength(3);
    const w1 = screen.getByLabelText("Barbell Bench Press set 1 weight in kg") as HTMLInputElement;
    const r1 = screen.getByLabelText("Barbell Bench Press set 1 reps") as HTMLInputElement;
    expect(w1.value).toBe("10");
    expect(r1.placeholder).toBe("9");
    expect(screen.getByText("0/3")).toBeTruthy();
  });

  it("one tap on ✓ logs the target, starts rest and updates the header totals", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));

    await waitFor(() => expect(screen.getByRole("timer")).toBeTruthy());
    expect(saveSet).toHaveBeenCalledWith({
      workoutId: WORKOUT,
      exerciseSlug: "barbell-bench-press",
      position: 1,
      setNumber: 1,
      weightKg: 10,
      reps: 9,
      rpe: null,
      setType: "normal",
    });
    expect(screen.getByRole("button", { name: "Barbell Bench Press set 1 saved" })).toBeTruthy();
    expect(screen.getByText("90 kg")).toBeTruthy(); // volume 10 × 9
    expect(screen.getByText("1/3")).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toMatch(/Next: set 2 · 10 kg × 9/);
  });

  it("logs what you actually typed, with RPE", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    const w = screen.getByLabelText("Barbell Bench Press set 1 weight in kg");
    await user.clear(w);
    await user.type(w, "12.5");
    await user.type(screen.getByLabelText("Barbell Bench Press set 1 reps"), "7");
    await user.selectOptions(screen.getByLabelText("Barbell Bench Press set 1 RPE (optional)"), "9");
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 12.5, reps: 7, rpe: 9 })));
  });

  it("shows a trophy when a set beats your records", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    const w = screen.getByLabelText("Barbell Bench Press set 1 weight in kg");
    await user.clear(w);
    await user.type(w, "12.5");
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(screen.getByLabelText(/Heaviest weight/)).toBeTruthy());
  });

  it("first time: no weight yet, asks for one", async () => {
    const user = userEvent.setup();
    renderLogger([curl]);
    expect(screen.getByText(/First time: pick a weight you could lift about 17 times/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save Dumbbell Curl set 1" }));
    expect(screen.getByRole("alert").textContent).toBe("Enter a weight");
    expect(saveSet).not.toHaveBeenCalled();
  });

  it("changes a set to a warm-up from the set menu", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: /Barbell Bench Press set 1: Normal\. Change set type/ }));
    await user.click(screen.getByRole("button", { name: /Warm-up/ }));
    expect(screen.getByRole("button", { name: /Barbell Bench Press set W: Warm-up/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set W" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ setType: "warmup", setNumber: 1 })));
  });

  it("shows server errors on the set and doesn't start rest", async () => {
    saveSet.mockResolvedValue({ ok: false, error: "Couldn't save that. Please try again." });
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/Couldn't save/));
    expect(screen.queryByRole("timer")).toBeNull();
  });

  it("supersets: no rest between the paired exercises, rest after the last one", async () => {
    const user = userEvent.setup();
    renderLogger([
      { ...bench, supersetGroup: 1 },
      { ...curl, supersetGroup: 1, targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 8, reps: 12 })) },
    ]);
    expect(screen.getAllByText("Superset A")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("timer")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save Dumbbell Curl set 1" }));
    await waitFor(() => expect(screen.getByRole("timer")).toBeTruthy());
  });

  it("adds an extra set", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: /Add set/ }));
    expect(screen.getByLabelText("Barbell Bench Press set 4 reps")).toBeTruthy();
  });

  it("explains deload weeks", () => {
    renderLogger([bench], { isDeload: true });
    expect(screen.getByText("Deload week")).toBeTruthy();
  });

  it("finish: confirms in a sheet and shows server errors", async () => {
    finishWorkout.mockResolvedValue({ ok: false, error: "Log at least one set, or discard this workout." });
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: "Finish" }));
    const sheet = within(screen.getByRole("dialog"));
    await user.type(sheet.getByLabelText(/Notes/), "Felt strong");
    await user.click(sheet.getByRole("button", { name: "Finish workout" }));
    await waitFor(() => expect(sheet.getByText(/Log at least one set/)).toBeTruthy());
    expect(finishWorkout).toHaveBeenCalledWith({ workoutId: WORKOUT, notes: "Felt strong" });
  });

  it("discards after an in-page confirmation (no browser pop-up)", async () => {
    discardWorkout.mockResolvedValue(undefined); // success redirects
    const confirmSpy = vi.spyOn(window, "confirm");
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: "Finish" }));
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

  it("adds an exercise from the picker", async () => {
    addExercise.mockResolvedValue({ ok: true, id: "we-9" });
    const user = userEvent.setup();
    renderLogger([bench], { library: [{ slug: "pull-up", name: "Pull-Up", primaryMuscle: "lats", equipment: "bodyweight" }] });
    await user.click(screen.getByRole("button", { name: /Add exercise/ }));
    await user.type(screen.getByLabelText("Search exercises"), "pull");
    await user.click(screen.getByRole("button", { name: /Pull-Up/ }));
    await waitFor(() => expect(addExercise).toHaveBeenCalledWith({ workoutId: WORKOUT, exerciseSlug: "pull-up" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("with no exercises, invites you to add some", () => {
    renderLogger([]);
    expect(screen.getByText("No exercises yet")).toBeTruthy();
  });
});

describe("WorkoutLogger without signal", () => {
  const offline = () => saveSet.mockRejectedValue(new TypeError("Failed to fetch"));

  it("a set logged without signal counts as done, starts rest, and waits on the phone", async () => {
    offline();
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));

    await waitFor(() => expect(screen.getByRole("timer")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Barbell Bench Press set 1 saved" })).toBeTruthy();
    expect(screen.getByLabelText("Saved on this phone, uploads when you have signal")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/Offline · 1 set saved on this phone/);
    expect(await store.loadQueue()).toHaveLength(1);
  });

  it("uploads waiting sets when the connection comes back", async () => {
    offline();
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());

    saveSet.mockReset().mockResolvedValue({ ok: true, id: "set-9" });
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ setNumber: 1, weightKg: 10, reps: 9 }));
    expect(screen.queryByLabelText("Saved on this phone, uploads when you have signal")).toBeNull();
    expect(await store.loadQueue()).toEqual([]);
  });

  it("finish waits until every set is uploaded", async () => {
    offline();
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());

    await user.click(screen.getByRole("button", { name: "Finish" }));
    const sheet = within(screen.getByRole("dialog"));
    await user.click(sheet.getByRole("button", { name: "Finish workout" }));
    await waitFor(() => expect(sheet.getByText(/1 set is still saved only on this phone/)).toBeTruthy());
    expect(finishWorkout).not.toHaveBeenCalled();
  });

  it("after a reload, sets still waiting on the phone show as done and upload", async () => {
    await store.saveQueue([
      {
        key: `${WORKOUT}|barbell-bench-press|1`,
        input: { workoutId: WORKOUT, exerciseSlug: "barbell-bench-press", position: 1, setNumber: 1, weightKg: 12.5, reps: 7, rpe: 8, setType: "normal" },
        queuedAt: 1,
        attempts: 0,
      },
    ]);
    saveSet.mockResolvedValue({ ok: true, id: "set-5" });
    renderLogger([bench]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Barbell Bench Press set 1 saved" })).toBeTruthy());
    expect((screen.getByLabelText("Barbell Bench Press set 1 weight in kg") as HTMLInputElement).value).toBe("12.5");
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ weightKg: 12.5, reps: 7, rpe: 8 })));
    await waitFor(async () => expect(await store.loadQueue()).toEqual([]));
  });

  it("removing a set that's still waiting drops it from the phone without calling the server", async () => {
    offline();
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());

    await user.click(screen.getByRole("button", { name: /Barbell Bench Press set 1: Normal. Change set type/ }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove set" }));
    await waitFor(async () => expect(await store.loadQueue()).toEqual([]));
    expect(deleteSet).not.toHaveBeenCalled();
  });
});
