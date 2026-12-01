// @vitest-environment jsdom
/**
 * Stage 5 parity behaviours of the live workout screen: copy last time's values, untick a set, add a set
 * that copies the one above, finish with unticked sets, multi-select / superset in the picker, the
 * equipment filter and recent exercises, and the rest timer kept in the browser.
 */
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_BESTS } from "@/lib/workouts/records";
import type { LoggerExercise } from "@/lib/workouts/viewModel";

const saveSet = vi.fn();
const deleteSet = vi.fn();
const finishWorkout = vi.fn();
const addExercise = vi.fn();
const setSuperset = vi.fn();
vi.mock("@/app/(app)/workout/actions", () => ({
  saveSet: (...a: unknown[]) => saveSet(...a),
  deleteSet: (...a: unknown[]) => deleteSet(...a),
  finishWorkout: (...a: unknown[]) => finishWorkout(...a),
  discardWorkout: vi.fn(),
  addExercise: (...a: unknown[]) => addExercise(...a),
  replaceExercise: vi.fn(),
  moveExercise: vi.fn(),
  removeExercise: vi.fn(),
  setSuperset: (...a: unknown[]) => setSuperset(...a),
  setRestTime: vi.fn(),
  updateExerciseNote: vi.fn(),
  createCustomExercise: vi.fn(),
  addWarmupSets: vi.fn(),
  reorderExercises: vi.fn(),
}));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const { WorkoutLogger } = await import("./WorkoutLogger");
const store = await import("@/lib/offline/store");
const { loadRest } = await import("@/lib/workouts/restStore");

const WORKOUT = "33333333-3333-4333-8333-333333333333";
const row = (n: number) => ({ setNumber: n, weightKg: null, reps: null });
const press: LoggerExercise = {
  id: "we-1",
  slug: "dumbbell-shoulder-press",
  name: "Dumbbell Shoulder Press",
  equipment: "dumbbell",
  trackingType: "weight_reps",
  position: 1,
  targetSets: 2,
  repMin: null,
  repMax: null,
  restSeconds: 90,
  supersetGroup: null,
  notes: null,
  targets: [1, 2].map(row),
  reason: "first_time",
  explanation: null,
  previous: [
    { weightKg: 20, reps: 10, durationSeconds: null, distanceM: null },
    { weightKg: 22.5, reps: 8, durationSeconds: null, distanceM: null },
  ],
  lastDate: "2026-11-28",
  bests: { ...EMPTY_BESTS },
  saved: [],
};
const library = [
  { slug: "pull-up", name: "Pull-Up", primaryMuscle: "lats", equipment: "bodyweight" },
  { slug: "barbell-row", name: "Barbell Row", primaryMuscle: "lats", equipment: "barbell" },
  { slug: "cable-row", name: "Cable Row", primaryMuscle: "lats", equipment: "cable" },
];
const renderLogger = (extra: Partial<Parameters<typeof WorkoutLogger>[0]> = {}) =>
  render(<WorkoutLogger workoutId={WORKOUT} name="Shoulders" isDeload={false} exercises={[press]} library={library} {...extra} />);
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

beforeEach(async () => {
  await store.clearQueue();
  saveSet.mockReset().mockResolvedValue({ ok: true, id: "set-1" });
  deleteSet.mockReset().mockResolvedValue({ ok: true });
  finishWorkout.mockReset();
  addExercise.mockReset();
  setSuperset.mockReset().mockResolvedValue({ ok: true });
  refresh.mockReset();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("set rows", () => {
  it("tapping the previous column copies last time's values into the row", async () => {
    const user = userEvent.setup();
    renderLogger();
    await user.click(screen.getByRole("button", { name: /set 2: last time 22.5 kg × 8. Use these values/ }));
    expect(field("Dumbbell Shoulder Press set 2 weight in kg").value).toBe("22.5");
    expect(field("Dumbbell Shoulder Press set 2 reps").value).toBe("8");
    expect(field("Dumbbell Shoulder Press set 1 weight in kg").value).toBe("");
  });

  it("tapping a ticked set unticks it: removed from the log, values kept", async () => {
    const user = userEvent.setup();
    renderLogger();
    await user.type(field("Dumbbell Shoulder Press set 1 weight in kg"), "20");
    await user.type(field("Dumbbell Shoulder Press set 1 reps"), "10");
    await user.click(screen.getByRole("button", { name: "Save Dumbbell Shoulder Press set 1" }));
    await user.click(await screen.findByRole("button", { name: "Dumbbell Shoulder Press set 1 saved" }));
    await waitFor(() => expect(deleteSet).toHaveBeenCalledWith({ id: "set-1" }));
    expect(screen.getByRole("button", { name: "Save Dumbbell Shoulder Press set 1" })).toBeTruthy();
    expect(field("Dumbbell Shoulder Press set 1 reps").value).toBe("10");
  });

  it("add set copies the last set's values", async () => {
    const user = userEvent.setup();
    renderLogger();
    await user.type(field("Dumbbell Shoulder Press set 2 weight in kg"), "24");
    await user.type(field("Dumbbell Shoulder Press set 2 reps"), "7");
    await user.click(screen.getByRole("button", { name: "Add set" }));
    expect(field("Dumbbell Shoulder Press set 3 weight in kg").value).toBe("24");
    expect(field("Dumbbell Shoulder Press set 3 reps").value).toBe("7");
  });

  it("the rest timer is kept in the browser so it survives leaving the screen", async () => {
    const user = userEvent.setup();
    renderLogger();
    await user.type(field("Dumbbell Shoulder Press set 1 weight in kg"), "20");
    await user.type(field("Dumbbell Shoulder Press set 1 reps"), "10");
    await user.click(screen.getByRole("button", { name: "Save Dumbbell Shoulder Press set 1" }));
    await screen.findByRole("timer");
    expect(loadRest(WORKOUT)?.totalSeconds).toBe(90);
    await user.click(screen.getByRole("button", { name: "Skip rest" }));
    expect(loadRest(WORKOUT)).toBeNull();
  });
});

describe("finishing with unticked sets", () => {
  it("asks first, and can log them all with the values shown", async () => {
    const user = userEvent.setup();
    renderLogger();
    await user.type(field("Dumbbell Shoulder Press set 1 weight in kg"), "20");
    await user.type(field("Dumbbell Shoulder Press set 1 reps"), "10");
    await user.click(screen.getByRole("button", { name: "Finish" }));
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.getByText(/1 set isn't ticked/)).toBeTruthy(); // set 2 is empty, so it doesn't count
    await user.click(sheet.getByRole("button", { name: "Log it" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ setNumber: 1, weightKg: 20, reps: 10 })));
    await waitFor(() => expect(sheet.queryByText(/isn't ticked/)).toBeNull());
    expect(screen.queryByRole("timer")).toBeNull(); // logging at the end doesn't start a rest
  });

  it("can leave them out", async () => {
    const user = userEvent.setup();
    renderLogger();
    await user.type(field("Dumbbell Shoulder Press set 1 reps"), "10");
    await user.type(field("Dumbbell Shoulder Press set 1 weight in kg"), "20");
    await user.click(screen.getByRole("button", { name: "Finish" }));
    await user.click(screen.getByRole("button", { name: "Leave out" }));
    expect(screen.queryByText(/isn't ticked/)).toBeNull();
    expect(saveSet).not.toHaveBeenCalled();
  });
});

describe("exercise picker", () => {
  it("adds several exercises at once as a superset", async () => {
    addExercise.mockResolvedValueOnce({ ok: true, id: "we-8" }).mockResolvedValueOnce({ ok: true, id: "we-9" });
    const user = userEvent.setup();
    renderLogger();
    await user.click(screen.getByRole("button", { name: /Add exercise/ }));
    const sheet = within(screen.getByRole("dialog"));
    await user.click(sheet.getByRole("button", { name: /Pull-Up/ }));
    await user.click(sheet.getByRole("button", { name: /Cable Row/ }));
    await user.click(sheet.getByRole("button", { name: /Superset/ }));
    await waitFor(() => expect(setSuperset).toHaveBeenCalledWith({ id: "we-8", join: true }));
    expect(addExercise.mock.calls.map((c) => (c[0] as { exerciseSlug: string }).exerciseSlug)).toEqual(["pull-up", "cable-row"]);
  });

  it("filters by equipment and shows recent exercises first", async () => {
    const user = userEvent.setup();
    renderLogger({ recent: ["cable-row"] });
    await user.click(screen.getByRole("button", { name: /Add exercise/ }));
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.getByText("Recent")).toBeTruthy();
    const names = sheet.getAllByRole("button", { pressed: false }).map((b) => b.textContent ?? "");
    expect(names.findIndex((n) => n.includes("Cable Row"))).toBeLessThan(names.findIndex((n) => n.includes("Pull-Up")));
    await user.click(within(sheet.getByRole("group", { name: "Filter by equipment" })).getByRole("button", { name: "barbell" }));
    expect(sheet.queryByRole("button", { name: /Pull-Up/ })).toBeNull();
    expect(sheet.getByRole("button", { name: /Barbell Row/ })).toBeTruthy();
  });
});
