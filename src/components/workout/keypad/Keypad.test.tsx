// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_BESTS } from "@/lib/workouts/records";
import type { LoggerExercise } from "@/lib/workouts/viewModel";

vi.mock("@/app/(app)/workout/actions", () => ({
  saveSet: vi.fn().mockResolvedValue({ ok: true, id: "s" }),
  deleteSet: vi.fn(),
  finishWorkout: vi.fn(),
  discardWorkout: vi.fn(),
  addExercise: vi.fn(),
  replaceExercise: vi.fn(),
  moveExercise: vi.fn(),
  removeExercise: vi.fn(),
  setSuperset: vi.fn(),
  setRestTime: vi.fn(),
  updateExerciseNote: vi.fn(),
  createCustomExercise: vi.fn(),
  addWarmupSets: vi.fn(),
  reorderExercises: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const { WorkoutLogger } = await import("../WorkoutLogger");
const { PlateSettingsProvider } = await import("../PlateSettings");
const { KeypadProvider } = await import("./Keypad");
const store = await import("@/lib/offline/store");

const WORKOUT = "22222222-2222-4222-8222-222222222222";
const bench: LoggerExercise = {
  id: "we-1",
  slug: "barbell-bench-press",
  name: "Barbell Bench Press",
  equipment: "barbell",
  trackingType: "weight_reps",
  position: 1,
  targetSets: 2,
  repMin: 6,
  repMax: 10,
  restSeconds: 150,
  supersetGroup: null,
  notes: null,
  targets: [1, 2].map((n) => ({ setNumber: n, weightKg: 60, reps: 8 })),
  reason: "add_reps",
  explanation: "",
  previous: [],
  lastDate: null,
  bests: EMPTY_BESTS,
  saved: [],
};
const plank: LoggerExercise = { ...bench, id: "we-2", slug: "plank", name: "Plank", trackingType: "duration", targets: [{ setNumber: 1, weightKg: null, reps: null, durationSeconds: 60 }], targetSets: 1 };

const renderLogger = (enabled: boolean, opts: { units?: { weight: "kg" | "lb"; distance: "km" | "mi" }; plates?: { kg: number[]; lb: number[] }; exercises?: LoggerExercise[] } = {}) =>
  render(
    <PlateSettingsProvider kit={{ plates: opts.plates ?? { kg: [20, 10, 5, 2.5, 1.25], lb: [45, 25, 10, 5, 2.5] }, bars: { kg: [20], lb: [45] } }}>
      <KeypadProvider enabled={enabled}>
        <WorkoutLogger workoutId={WORKOUT} name="Push" isDeload={false} exercises={opts.exercises ?? [bench]} units={opts.units} />
      </KeypadProvider>
    </PlateSettingsProvider>,
  );
const weight1 = () => screen.getByLabelText("Barbell Bench Press set 1 weight in kg") as HTMLInputElement;
const reps1 = () => screen.getByLabelText("Barbell Bench Press set 1 reps") as HTMLInputElement;
const keypad = () => within(screen.getByRole("group", { name: "Number keypad" }));

beforeEach(async () => {
  await store.clearQueue();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("app keypad off (system keyboard)", () => {
  it("leaves the cells as they were", async () => {
    const user = userEvent.setup();
    renderLogger(false);
    expect(weight1().type).toBe("number");
    expect(weight1().getAttribute("inputmode")).toBe("decimal");
    expect(reps1().getAttribute("inputmode")).toBe("numeric");
    await user.click(weight1());
    expect(screen.queryByRole("group", { name: "Number keypad" })).toBeNull();
  });
});

describe("app keypad on", () => {
  it("opens on tap with the phone keyboard off and types a decimal weight (first key replaces)", async () => {
    const user = userEvent.setup();
    renderLogger(true);
    expect(weight1().getAttribute("inputmode")).toBe("none");
    expect(weight1().value).toBe("60");
    await user.click(weight1());
    const k = keypad();
    expect(k.getByText("Barbell Bench Press set 1 weight in kg")).toBeTruthy();
    for (const name of ["1", "2", "Decimal point", "5"]) await user.click(k.getByRole("button", { name }));
    expect(weight1().value).toBe("12.5");
    expect(document.activeElement).toBe(weight1()); // taps keep focus in the cell
    await user.click(k.getByRole("button", { name: "Delete last digit" }));
    expect(weight1().value).toBe("12.");
  });

  it("± steps weight by the smallest plate pair and reps by one", async () => {
    const user = userEvent.setup();
    renderLogger(true);
    await user.click(weight1());
    await user.click(keypad().getByRole("button", { name: "Plus 2.5 kg" }));
    expect(weight1().value).toBe("62.5");
    await user.click(keypad().getByRole("button", { name: "Minus 2.5 kg" }));
    await user.click(keypad().getByRole("button", { name: "Minus 2.5 kg" }));
    expect(weight1().value).toBe("57.5");
    await user.click(reps1());
    expect(keypad().getByRole("button", { name: "Decimal point" })).toHaveProperty("disabled", true);
    await user.click(keypad().getByRole("button", { name: "Plus 1 rep" }));
    expect(reps1().value).toBe("9"); // empty cell starts from the target shown
  });

  it("uses your own plates and the unit (lb)", async () => {
    const user = userEvent.setup();
    renderLogger(true, { units: { weight: "lb", distance: "mi" }, plates: { kg: [20], lb: [45, 10, 5] } });
    const w = screen.getByLabelText("Barbell Bench Press set 1 weight in lb") as HTMLInputElement;
    await user.click(w);
    expect(keypad().getByRole("button", { name: "Plus 10 lb" })).toBeTruthy();
  });

  it("Next moves along the row then to the next set; Done closes and focus returns", async () => {
    const user = userEvent.setup();
    renderLogger(true);
    await user.click(weight1());
    await user.click(keypad().getByRole("button", { name: "Next" }));
    expect(document.activeElement).toBe(reps1());
    expect(keypad().getByText("Barbell Bench Press set 1 reps")).toBeTruthy();
    await user.click(keypad().getByRole("button", { name: "7" }));
    expect(reps1().value).toBe("7");
    await user.click(keypad().getByRole("button", { name: "Next" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Barbell Bench Press set 2 weight in kg"));
    await user.click(keypad().getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("group", { name: "Number keypad" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText("Barbell Bench Press set 2 weight in kg"));
  });

  it("works from the keyboard: Tab reaches the keys, Escape closes and puts focus back", async () => {
    const user = userEvent.setup();
    renderLogger(true);
    await user.click(weight1());
    await user.tab();
    expect(document.activeElement).toBe(keypad().getByRole("button", { name: "1" }));
    await user.keyboard("{Enter}");
    expect(weight1().value).toBe("1");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("group", { name: "Number keypad" })).toBeNull());
    expect(document.activeElement).toBe(weight1());
    // A hardware keyboard still types straight into the cell.
    await user.clear(weight1());
    await user.type(weight1(), "42.5");
    expect(weight1().value).toBe("42.5");
  });

  it("times get a colon key and no ± keys", async () => {
    const user = userEvent.setup();
    renderLogger(true, { exercises: [plank] });
    const t = screen.getByLabelText("Plank set 1 time (minutes:seconds)") as HTMLInputElement;
    await user.click(t);
    for (const name of ["1", "Colon (minutes:seconds)", "3", "0"]) await user.click(keypad().getByRole("button", { name }));
    expect(t.value).toBe("1:30");
    expect(keypad().queryByRole("button", { name: /^Plus/ })).toBeNull();
  });
});
