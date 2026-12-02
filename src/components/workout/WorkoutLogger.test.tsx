// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_BESTS } from "@/lib/workouts/records";
import type { LoggerExercise } from "@/lib/workouts/viewModel";

const saveSet = vi.fn();
const deleteSet = vi.fn();
const finishWorkout = vi.fn();
const discardWorkout = vi.fn();
const addExercise = vi.fn();
const createCustomExercise = vi.fn();
const addWarmupSets = vi.fn();
const reorderExercises = vi.fn();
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
  createCustomExercise: (...a: unknown[]) => createCustomExercise(...a),
  addWarmupSets: (...a: unknown[]) => addWarmupSets(...a),
  reorderExercises: (...a: unknown[]) => reorderExercises(...a),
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
  trackingType: "weight_reps",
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
  previous: [1, 2, 3].map(() => ({ weightKg: 10, reps: 8, durationSeconds: null, distanceM: null })),
  lastDate: "2026-11-30",
  bests: { ...EMPTY_BESTS, heaviestKg: 10, bestE1RM: 12.7, bestSetVolume: 80 },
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
afterEach(() => {
  cleanup();
  localStorage.clear(); // the rest timer is kept in the browser between screens
});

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
      durationSeconds: null,
      distanceM: null,
      rpe: null,
      setType: "normal",
    });
    expect(screen.getByRole("button", { name: "Barbell Bench Press set 1 saved" })).toBeTruthy();
    expect(screen.getByText("90 kg")).toBeTruthy(); // volume 10 × 9
    expect(screen.getByText("1/3")).toBeTruthy();
    expect(screen.getByRole("timer").textContent).toMatch(/Next: set 2 · 10 kg × 9/);
  });

  it("hides the RPE column until it's switched on", () => {
    renderLogger([bench]);
    expect(screen.queryByLabelText("Barbell Bench Press set 1 RPE (optional)")).toBeNull();
  });

  it("logs what you actually typed, with RPE", async () => {
    localStorage.setItem("fitplan.showRpe", "1");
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

  it("adds warm-up sets in front of the working sets, which keep their set targets", async () => {
    const user = userEvent.setup();
    const heavy: LoggerExercise = { ...bench, targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 100, reps: 5 })) };
    addWarmupSets.mockResolvedValue({ ok: true, sets: [{ weightKg: 20, reps: 10 }, { weightKg: 60, reps: 5 }] });
    saveSet.mockResolvedValue({ ok: true, id: "s1" });
    renderLogger([heavy]);
    await user.click(screen.getByRole("button", { name: "Add warm-up sets for Barbell Bench Press" }));
    const dialog = screen.getByRole("dialog", { name: "Warm-up sets" });
    expect(within(dialog).getByText("20 kg × 10")).toBeTruthy(); // preview from the same rules the server uses
    await user.click(within(dialog).getByRole("button", { name: "Add warm-up sets" }));
    expect(addWarmupSets).toHaveBeenCalledWith({ id: "we-1", workingKg: 100 });
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Barbell Bench Press set W: Warm-up/ })).toHaveLength(2));
    expect((screen.getAllByLabelText("Barbell Bench Press set W weight in kg")[0] as HTMLInputElement).value).toBe("20");
    // The first working set is now set number 3 on the server.
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ setNumber: 3, setType: "normal", weightKg: 100 })));
    // Once sets exist, warm-ups can't be inserted any more.
    expect(screen.queryByRole("button", { name: "Add warm-up sets for Barbell Bench Press" })).toBeNull();
  });

  it("reorders exercises from the menu with the drag list's arrow buttons", async () => {
    const user = userEvent.setup();
    reorderExercises.mockResolvedValue({ ok: true });
    renderLogger([bench, curl]);
    await user.click(screen.getByRole("button", { name: "Barbell Bench Press options" }));
    await user.click(screen.getByRole("button", { name: /Reorder exercises/ }));
    const dialog = screen.getByRole("dialog", { name: "Reorder exercises" });
    await user.click(within(dialog).getByRole("button", { name: "Move Dumbbell Curl up" }));
    await user.click(within(dialog).getByRole("button", { name: "Save order" }));
    await waitFor(() => expect(reorderExercises).toHaveBeenCalledWith({ workoutId: WORKOUT, ids: ["we-2", "we-1"] }));
    expect(refresh).toHaveBeenCalled();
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

  it("routine workouts start with the routine's set types (warm-up first) and save them", async () => {
    const user = userEvent.setup();
    const fromRoutine: LoggerExercise = {
      ...bench,
      reason: "routine",
      explanation: "Targets from your routine.",
      targets: [
        { setNumber: 1, setType: "warmup", weightKg: 40, reps: 10 },
        { setNumber: 2, setType: "normal", weightKg: 60, reps: 8 },
        { setNumber: 3, setType: "drop", weightKg: 50, reps: 10 },
      ],
    };
    renderLogger([fromRoutine]);
    expect(screen.getByRole("button", { name: /Barbell Bench Press set W: Warm-up/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Barbell Bench Press set 2: Drop set/ })).toBeTruthy();
    expect(screen.getByText("Targets from your routine.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set W" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ setNumber: 1, setType: "warmup", weightKg: 40, reps: 10 })));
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
    // The next round starts again from the first exercise of the superset, named.
    expect(screen.getByRole("timer").textContent).toMatch(/Next: Barbell Bench Press set 2 · 10 kg × 9/);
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
    expect((sheet.getByLabelText("Title") as HTMLInputElement).value).toBe("Upper A");
    await user.clear(sheet.getByLabelText("Title"));
    await user.type(sheet.getByLabelText("Title"), "Push day");
    await user.click(sheet.getByRole("button", { name: "Finish workout" }));
    await waitFor(() => expect(sheet.getByText(/Log at least one set/)).toBeTruthy());
    expect(finishWorkout).toHaveBeenCalledWith({ workoutId: WORKOUT, notes: "Felt strong", name: "Push day" });
  });

  it("finish: the sheet doesn't reappear when Next shows the kept-alive page again after the redirect", async () => {
    finishWorkout.mockReturnValue(new Promise(() => {})); // a redirect never returns to the caller
    const user = userEvent.setup();
    const ui = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <WorkoutLogger workoutId={WORKOUT} name="Upper A" isDeload={false} exercises={[bench]} />
      </Activity>
    );
    const { rerender } = render(ui("visible"));
    await user.click(screen.getByRole("button", { name: "Finish" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Finish workout" }));
    rerender(ui("hidden"));
    rerender(ui("visible"));
    await waitFor(() => expect(screen.queryByLabelText("Title")).toBeNull());
  });

  it("discards after an in-page confirmation (no browser pop-up)", async () => {
    discardWorkout.mockResolvedValue(undefined); // success redirects
    const confirmSpy = vi.spyOn(window, "confirm");
    const user = userEvent.setup();
    renderLogger([bench]);
    // The red button under the exercises (first in the page) goes straight to the confirmation.
    await user.click(screen.getAllByRole("button", { name: "Discard workout" })[0]);
    expect(screen.getByRole("alertdialog").textContent).toMatch(/can't be undone/);
    await user.click(screen.getByRole("button", { name: "Keep workout" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(discardWorkout).not.toHaveBeenCalled();

    await user.click(screen.getAllByRole("button", { name: "Discard workout" })[0]);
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
    expect(addExercise).not.toHaveBeenCalled(); // tapping selects; several can be added at once
    await user.click(screen.getByRole("button", { name: "Add 1 exercise" }));
    await waitFor(() => expect(addExercise).toHaveBeenCalledWith({ workoutId: WORKOUT, exerciseSlug: "pull-up" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("creates a custom exercise with how it's measured", async () => {
    createCustomExercise.mockResolvedValue({ ok: true, id: "custom-0a1b2c3d4e" });
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: /Add exercise/ }));
    await user.type(screen.getByLabelText("Search exercises"), "Sled Push");
    await user.click(screen.getByRole("button", { name: /Create a custom exercise/ }));
    await user.selectOptions(screen.getByLabelText(/How it's measured/), "weight_distance");
    await user.click(screen.getByRole("button", { name: "Create and add" }));
    await waitFor(() => expect(createCustomExercise).toHaveBeenCalledWith(expect.objectContaining({ name: "Sled Push", trackingType: "weight_distance", workoutId: WORKOUT })));
  });

  it("with no exercises, invites you to add some", () => {
    renderLogger([]);
    expect(screen.getByText("No exercises yet")).toBeTruthy();
  });
});

describe("WorkoutLogger units and tracking types", () => {
  const LB = { weight: "lb" as const, distance: "mi" as const };
  const lbKg = (lb: number) => Math.round(lb * 0.45359237 * 100) / 100;

  it("shows and accepts pounds; sends kg", async () => {
    const user = userEvent.setup();
    const pressLb: LoggerExercise = {
      ...bench,
      targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: lbKg(135), reps: 9 })),
      previous: [1, 2, 3].map(() => ({ weightKg: lbKg(135), reps: 8, durationSeconds: null, distanceM: null })),
    };
    renderLogger([pressLb], { units: LB });
    expect(screen.getAllByText("135 × 8")).toHaveLength(3);
    const w1 = screen.getByLabelText("Barbell Bench Press set 1 weight in lb") as HTMLInputElement;
    expect(w1.value).toBe("135");
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ weightKg: lbKg(135), reps: 9 })));
    expect(screen.getByText("1,215 lb")).toBeTruthy(); // volume 135 × 9
    const w2 = screen.getByLabelText("Barbell Bench Press set 2 weight in lb");
    await user.clear(w2);
    await user.type(w2, "140");
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 2" }));
    await waitFor(() => expect(saveSet).toHaveBeenLastCalledWith(expect.objectContaining({ setNumber: 2, weightKg: lbKg(140) })));
    expect((screen.getByLabelText("Barbell Bench Press set 2 weight in lb") as HTMLInputElement).value).toBe("140");
  });

  it("plank: a time column only; typed m:ss is sent as seconds", async () => {
    const user = userEvent.setup();
    const plank: LoggerExercise = {
      ...bench,
      id: "we-p",
      slug: "plank",
      name: "Plank",
      equipment: "bodyweight",
      trackingType: "duration",
      targets: [1, 2].map((n) => ({ setNumber: n, weightKg: null, reps: null, durationSeconds: 45 })),
      targetSets: 2,
      previous: [{ weightKg: null, reps: null, durationSeconds: 40, distanceM: null }],
      bests: { ...EMPTY_BESTS, longestSeconds: 40 },
      explanation: "↑ +5 s",
      reason: "add_time",
    };
    renderLogger([plank]);
    expect(screen.queryByLabelText("Plank set 1 reps")).toBeNull();
    expect(screen.queryByLabelText(/Plank set 1 weight/)).toBeNull();
    expect(screen.getByText("0:40")).toBeTruthy();
    expect((screen.getByLabelText("Plank set 1 time (minutes:seconds)") as HTMLInputElement).placeholder).toBe("0:45");
    await user.click(screen.getByRole("button", { name: "Save Plank set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ weightKg: null, reps: null, durationSeconds: 45, distanceM: null })));
    await waitFor(() => expect(screen.getByLabelText(/Longest time/)).toBeTruthy());
    await user.type(screen.getByLabelText("Plank set 2 time (minutes:seconds)"), "1:05");
    await user.click(screen.getByRole("button", { name: "Save Plank set 2" }));
    await waitFor(() => expect(saveSet).toHaveBeenLastCalledWith(expect.objectContaining({ setNumber: 2, durationSeconds: 65 })));
  });

  it("run: distance in miles and time; sent as metres and seconds", async () => {
    const user = userEvent.setup();
    const run: LoggerExercise = {
      ...curl,
      id: "we-r",
      slug: "treadmill-run",
      name: "Treadmill Run",
      equipment: "machine",
      trackingType: "distance_duration",
      targetSets: 1,
      targets: [{ setNumber: 1, weightKg: null, reps: null, distanceM: null, durationSeconds: null }],
    };
    renderLogger([run], { units: LB });
    await user.click(screen.getByRole("button", { name: "Save Treadmill Run set 1" }));
    expect(screen.getByRole("alert").textContent).toBe("Enter a distance or a time");
    await user.type(screen.getByLabelText("Treadmill Run set 1 distance in mi"), "3.1");
    await user.type(screen.getByLabelText("Treadmill Run set 1 time (minutes:seconds)"), "27:30");
    await user.click(screen.getByRole("button", { name: "Save Treadmill Run set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ distanceM: 4988.97, durationSeconds: 1650, weightKg: null, reps: null })));
  });

  it("bodyweight: reps only; assisted: assistance and reps", async () => {
    const user = userEvent.setup();
    const pushUp: LoggerExercise = { ...curl, id: "we-u", slug: "push-up", name: "Push-Up", equipment: "bodyweight", trackingType: "bodyweight_reps", targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: null, reps: 12 })) };
    const assisted: LoggerExercise = {
      ...curl,
      id: "we-a",
      slug: "assisted-pull-up",
      name: "Assisted Pull-Up",
      equipment: "machine",
      position: 2,
      trackingType: "assisted_bodyweight",
      targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 25, reps: 8 })),
      previous: [{ weightKg: 30, reps: 8, durationSeconds: null, distanceM: null }],
    };
    renderLogger([pushUp, assisted]);
    expect(screen.queryByLabelText(/Push-Up set 1 weight/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save Push-Up set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ exerciseSlug: "push-up", weightKg: null, reps: 12 })));
    expect(screen.getByText("−30 × 8")).toBeTruthy();
    expect((screen.getByLabelText("Assisted Pull-Up set 1 assistance in kg") as HTMLInputElement).value).toBe("25");
    await user.click(screen.getByRole("button", { name: "Save Assisted Pull-Up set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenLastCalledWith(expect.objectContaining({ exerciseSlug: "assisted-pull-up", weightKg: 25, reps: 8 })));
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
