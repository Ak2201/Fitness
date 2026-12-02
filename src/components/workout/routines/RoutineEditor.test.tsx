// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyRoutineSet } from "@/lib/workouts/routines";

const saveRoutine = vi.fn();
vi.mock("@/app/(app)/workout/routines/actions", () => ({ saveRoutine: (...a: unknown[]) => saveRoutine(...a) }));
vi.mock("@/app/(app)/workout/actions", () => ({ createCustomExercise: vi.fn() }));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn(), back: vi.fn() }) }));

const { RoutineEditor } = await import("./RoutineEditor");

const library = [
  { slug: "barbell-bench-press", name: "Barbell Bench Press", primaryMuscle: "chest", equipment: "barbell" },
  { slug: "barbell-back-squat", name: "Barbell Back Squat", primaryMuscle: "quads", equipment: "barbell" },
  { slug: "plank", name: "Plank", primaryMuscle: "abs", equipment: "bodyweight" },
];
const types = { "barbell-bench-press": "weight_reps", "barbell-back-squat": "weight_reps", plank: "duration" } as const;
const ROUTINE = "33333333-3333-4333-8333-333333333333";
const initial = {
  id: ROUTINE,
  name: "Push",
  notes: null,
  folderId: null,
  exercises: [
    { exerciseSlug: "barbell-bench-press", supersetGroup: null, restSeconds: 120, notes: null, sets: [{ ...emptyRoutineSet("warmup") }, { ...emptyRoutineSet(), weightKg: 61.23, repMin: 8, repMax: 12 }] },
    { exerciseSlug: "plank", supersetGroup: null, restSeconds: 60, notes: null, sets: [{ ...emptyRoutineSet(), durationSeconds: 45 }] },
  ],
};

beforeEach(() => {
  saveRoutine.mockReset().mockResolvedValue({ ok: true, id: ROUTINE });
  push.mockReset();
});
afterEach(cleanup);

describe("RoutineEditor", () => {
  it("shows sets in the user's unit with inputs that fit each exercise", () => {
    render(<RoutineEditor initial={initial} folders={[]} library={library} types={types} units={{ weight: "lb", distance: "mi" }} />);
    expect((screen.getByLabelText("Barbell Bench Press set 1 weight in lb") as HTMLInputElement).value).toBe("135");
    expect((screen.getByLabelText("Barbell Bench Press set 1 reps") as HTMLInputElement).value).toBe("8-12");
    expect((screen.getByLabelText("Barbell Bench Press set W type") as HTMLInputElement).value).toBe("warmup");
    expect((screen.getByLabelText("Plank set 1 duration") as HTMLInputElement).value).toBe("0:45");
    expect(screen.queryByLabelText("Plank set 1 weight in lb")).toBeNull();
  });

  it("saves edits (add a set, superset, rest, reorder) with values converted to kg", async () => {
    const user = userEvent.setup();
    render(<RoutineEditor initial={initial} folders={[{ id: "44444444-4444-4444-8444-444444444444", name: "PPL" }]} library={library} types={types} units={{ weight: "lb", distance: "mi" }} />);
    await user.click(screen.getAllByRole("button", { name: "Add set" })[0]);
    await user.clear(screen.getByLabelText("Barbell Bench Press set 2 reps"));
    await user.type(screen.getByLabelText("Barbell Bench Press set 2 reps"), "6");
    await user.click(screen.getByRole("button", { name: "Superset with next" }));
    await user.selectOptions(screen.getByLabelText("Plank rest timer"), "30");
    await user.selectOptions(screen.getByLabelText("Folder"), "PPL");
    await user.click(screen.getByRole("button", { name: "Move Plank up" }));
    await user.click(screen.getByRole("button", { name: "Save routine" }));
    await waitFor(() => expect(saveRoutine).toHaveBeenCalled());
    const arg = saveRoutine.mock.calls[0][0];
    expect(arg).toMatchObject({ id: ROUTINE, name: "Push", folderId: "44444444-4444-4444-8444-444444444444" });
    expect(arg.exercises.map((e: { exerciseSlug: string; supersetGroup: number | null; restSeconds: number }) => [e.exerciseSlug, e.supersetGroup, e.restSeconds])).toEqual([
      ["plank", 1, 30],
      ["barbell-bench-press", 1, 120],
    ]);
    expect(arg.exercises[1].sets).toEqual([
      emptyRoutineSet("warmup"),
      { ...emptyRoutineSet(), weightKg: 61.23, repMin: 8, repMax: 12 },
      { ...emptyRoutineSet(), weightKg: 61.23, reps: 6 },
    ]);
    expect(push).toHaveBeenCalledWith(`/workout/routines/${ROUTINE}`);
  });

  it("adds several picked exercises at once, as a superset", async () => {
    const user = userEvent.setup();
    const lib = [...library, { slug: "deadlift", name: "Deadlift", primaryMuscle: "hamstrings", equipment: "barbell" }];
    render(<RoutineEditor initial={initial} folders={[]} library={lib} types={{ ...types, deadlift: "weight_reps" }} />);
    await user.click(screen.getByRole("button", { name: /Add exercise/ }));
    const sheet = within(screen.getByRole("dialog"));
    await user.click(sheet.getByRole("button", { name: /Barbell Back Squat/ }));
    await user.click(sheet.getByRole("button", { name: /Deadlift/ }));
    await user.click(sheet.getByRole("button", { name: /Superset/ }));
    await user.click(screen.getByRole("button", { name: "Save routine" }));
    await waitFor(() => expect(saveRoutine).toHaveBeenCalled());
    const ex = saveRoutine.mock.calls[0][0].exercises as { exerciseSlug: string; supersetGroup: number | null }[];
    expect(ex.map((e) => e.exerciseSlug)).toEqual(["barbell-bench-press", "plank", "barbell-back-squat", "deadlift"]);
    expect(ex[2].supersetGroup).not.toBeNull();
    expect(ex[3].supersetGroup).toBe(ex[2].supersetGroup);
  });

  it("explains bad input instead of saving", async () => {
    const user = userEvent.setup();
    render(<RoutineEditor initial={initial} folders={[]} library={library} types={types} />);
    await user.clear(screen.getByLabelText("Barbell Bench Press set 1 reps"));
    await user.type(screen.getByLabelText("Barbell Bench Press set 1 reps"), "12-8");
    await user.click(screen.getByRole("button", { name: "Save routine" }));
    expect(screen.getByRole("alert").textContent).toBe("Barbell Bench Press, set 1: Use a rep range like 8-12 (1 to 50)");
    expect(saveRoutine).not.toHaveBeenCalled();
  });
});
