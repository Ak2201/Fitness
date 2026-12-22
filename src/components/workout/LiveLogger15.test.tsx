// @vitest-environment jsdom
/**
 * Phase 15 live-logger parity: workout settings in the logger (rest rules, sound, vibration, RPE, keep screen on),
 * warm-up rest, supersets with any exercise (and auto-scroll), stopwatch for timed sets, pinned notes, the 0-rep check.
 */
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_BESTS } from "@/lib/workouts/records";
import { DEFAULT_WORKOUT_SETTINGS, type WorkoutSettings } from "@/lib/workouts/settings";
import type { LoggerExercise } from "@/lib/workouts/viewModel";

const saveSet = vi.fn();
const setRestTime = vi.fn();
const supersetWith = vi.fn();
const pinExerciseNote = vi.fn();
const updateExerciseNote = vi.fn();
vi.mock("@/app/(app)/workout/actions", () => ({
  saveSet: (...a: unknown[]) => saveSet(...a),
  deleteSet: vi.fn(),
  finishWorkout: vi.fn(),
  discardWorkout: vi.fn(),
  addExercise: vi.fn(),
  replaceExercise: vi.fn(),
  moveExercise: vi.fn(),
  removeExercise: vi.fn(),
  setSuperset: vi.fn(),
  setRestTime: (...a: unknown[]) => setRestTime(...a),
  supersetWith: (...a: unknown[]) => supersetWith(...a),
  pinExerciseNote: (...a: unknown[]) => pinExerciseNote(...a),
  updateExerciseNote: (...a: unknown[]) => updateExerciseNote(...a),
  createCustomExercise: vi.fn(),
  addWarmupSets: vi.fn(),
  reorderExercises: vi.fn(),
}));
const beep = vi.fn();
vi.mock("@/lib/workouts/beep", () => ({ beep: () => beep(), primeBeep: vi.fn() }));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const { WorkoutLogger } = await import("./WorkoutLogger");
const { RestTimer } = await import("./RestTimer");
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
  pinnedNote: null,
  targets: [1, 2, 3].map((n) => ({ setNumber: n, weightKg: 10, reps: 9 })),
  reason: "add_reps",
  explanation: null,
  previous: [],
  lastDate: null,
  bests: { ...EMPTY_BESTS },
  saved: [],
};
const curl: LoggerExercise = { ...bench, id: "we-2", slug: "dumbbell-curl", name: "Dumbbell Curl", equipment: "dumbbell", position: 2 };
const row: LoggerExercise = { ...bench, id: "we-3", slug: "seated-cable-row", name: "Seated Cable Row", equipment: "cable", position: 3 };
const plank: LoggerExercise = {
  ...bench,
  id: "we-p",
  slug: "plank",
  name: "Plank",
  equipment: "bodyweight",
  trackingType: "duration",
  targetSets: 1,
  targets: [{ setNumber: 1, weightKg: null, reps: null, durationSeconds: null }],
};

const settingsWith = (over: Partial<WorkoutSettings>): WorkoutSettings => ({ ...DEFAULT_WORKOUT_SETTINGS, ...over });
const renderLogger = (exercises: LoggerExercise[], settings?: WorkoutSettings) =>
  render(<WorkoutLogger workoutId={WORKOUT} name="Upper A" isDeload={false} exercises={exercises} settings={settings} />);

beforeEach(async () => {
  await store.clearQueue();
  saveSet.mockReset().mockResolvedValue({ ok: true, id: "set-1" });
  for (const f of [setRestTime, supersetWith, pinExerciseNote, updateExerciseNote]) f.mockReset().mockResolvedValue({ ok: true });
  beep.mockReset();
  refresh.mockReset();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

describe("rest uses the workout settings", () => {
  it("after a warm-up set, the exercise's warm-up rest", async () => {
    const user = userEvent.setup();
    const ex = { ...bench, warmupRestSeconds: 30, targets: [{ setNumber: 1, weightKg: 5, reps: 10, setType: "warmup" as const }, ...bench.targets.slice(1)] };
    renderLogger([ex]);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set W" }));
    await waitFor(() => expect(screen.getByRole("timer").getAttribute("aria-label")).toMatch(/^Rest (30s|29s) left$/));
  });

  it("after a warm-up with no warm-up rest of its own, the rest from settings", async () => {
    const user = userEvent.setup();
    const ex = { ...bench, targets: [{ setNumber: 1, weightKg: 5, reps: 10, setType: "warmup" as const }, ...bench.targets.slice(1)] };
    renderLogger([ex], settingsWith({ warmupRestSeconds: 45 }));
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set W" }));
    await waitFor(() => expect(screen.getByRole("timer").getAttribute("aria-label")).toMatch(/^Rest (45s|44s) left$/));
  });

  it("no rest before a drop set, unless the settings ask for it", async () => {
    const user = userEvent.setup();
    const ex = { ...bench, targets: [bench.targets[0], { ...bench.targets[1], setType: "drop" as const }, bench.targets[2]] };
    renderLogger([ex]);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalled());
    await screen.findByRole("button", { name: "Barbell Bench Press set 1 saved" });
    expect(screen.queryByRole("timer")).toBeNull();
    cleanup();
    renderLogger([ex], settingsWith({ restAfterDropSet: true }));
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(screen.getByRole("timer")).toBeTruthy());
  });

  it("the RPE column shows when it's on in Workout settings", () => {
    renderLogger([bench], settingsWith({ showRpe: true }));
    expect(screen.getByLabelText("Barbell Bench Press set 1 RPE (optional)")).toBeTruthy();
  });
});

describe("rest over: sound and vibration follow the settings", () => {
  const vibrate = vi.fn();
  beforeEach(() => {
    vibrate.mockReset();
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
  });
  const ended = () => ({ endsAt: Date.now() - 100, totalSeconds: 60 });

  it("beeps and vibrates by default", async () => {
    render(<RestTimer rest={ended()} onAdjust={() => {}} onClose={() => {}} />);
    await waitFor(() => expect(screen.getByText("Rest done. Go!")).toBeTruthy());
    expect(beep).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it("stays quiet and still when both are off", async () => {
    render(<RestTimer rest={ended()} onAdjust={() => {}} onClose={() => {}} sound={false} vibration={false} />);
    await waitFor(() => expect(screen.getByText("Rest done. Go!")).toBeTruthy());
    expect(beep).not.toHaveBeenCalled();
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe("keep screen on", () => {
  const release = vi.fn().mockResolvedValue(undefined);
  const request = vi.fn();
  beforeEach(() => {
    release.mockClear();
    request.mockReset().mockResolvedValue({ release });
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, "wakeLock");
  });

  it("holds a screen wake lock while the logger is open and lets it go on leave", async () => {
    const view = renderLogger([bench]);
    await waitFor(() => expect(request).toHaveBeenCalledWith("screen"));
    view.unmount();
    await waitFor(() => expect(release).toHaveBeenCalled());
  });

  it("takes the lock again when the page is shown again", async () => {
    renderLogger([bench]);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  });

  it("doesn't ask when Keep screen on is off", async () => {
    renderLogger([bench], settingsWith({ keepScreenOn: false }));
    await new Promise((r) => setTimeout(r, 10));
    expect(request).not.toHaveBeenCalled();
  });

  it("silently works without the API", async () => {
    Reflect.deleteProperty(navigator, "wakeLock");
    renderLogger([bench]);
    expect(screen.getByRole("heading", { name: "Upper A" })).toBeTruthy();
  });
});

describe("zero reps", () => {
  it("asks before logging 0 reps, and logs only after a yes", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.type(screen.getByLabelText("Barbell Bench Press set 1 reps"), "0");
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    const ask = await screen.findByRole("alertdialog");
    expect(ask.textContent).toMatch(/Log 0 reps\?/);
    expect(saveSet).not.toHaveBeenCalled();
    await user.click(within(ask).getByRole("button", { name: "Log 0 reps" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ setNumber: 1, reps: 0 })));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("Cancel goes back to the row without saving", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.type(screen.getByLabelText("Barbell Bench Press set 1 reps"), "0");
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(saveSet).not.toHaveBeenCalled();
  });

  it("changing the row after the question takes it away (it never saves other values as 0)", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    const reps = screen.getByLabelText("Barbell Bench Press set 1 reps");
    await user.type(reps, "0");
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await screen.findByRole("alertdialog");
    await user.clear(reps);
    await user.type(reps, "5");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ reps: 5 })));
  });

  it("Finish's 'Log them' doesn't save a 0-rep set without asking either", async () => {
    const user = userEvent.setup();
    renderLogger([{ ...bench, targetSets: 1, targets: [bench.targets[0]] }]);
    await user.type(screen.getByLabelText("Barbell Bench Press set 1 reps"), "0");
    await user.click(screen.getByRole("button", { name: "Finish" }));
    await user.click(screen.getByRole("button", { name: "Log it" }));
    await waitFor(() => expect(screen.getAllByRole("alertdialog").some((d) => /Log 0 reps\?/.test(d.textContent ?? ""))).toBe(true));
    expect(saveSet).not.toHaveBeenCalled();
  });
});

describe("stopwatch for timed sets", () => {
  it("counts up from the start time and fills the time when stopped", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderLogger([plank]);
    const field = screen.getByLabelText("Plank set 1 time (minutes:seconds)") as HTMLInputElement;
    await user.click(screen.getByRole("button", { name: "Start stopwatch for Plank set 1" }));
    await act(async () => {
      vi.advanceTimersByTime(3_000);
    });
    expect(field.value).toBe("0:03");
    await user.click(screen.getByRole("button", { name: "Stop stopwatch for Plank set 1" }));
    const stopped = field.value;
    await act(async () => {
      vi.advanceTimersByTime(5_000);
    });
    expect(field.value).toBe(stopped);
    await user.click(screen.getByRole("button", { name: "Save Plank set 1" }));
    await waitFor(() => expect(saveSet).toHaveBeenCalledWith(expect.objectContaining({ durationSeconds: Number(stopped.split(":")[1]) })));
  });

  it("only timed exercises get one", () => {
    renderLogger([bench]);
    expect(screen.queryByRole("button", { name: /stopwatch/ })).toBeNull();
  });
});

describe("supersets", () => {
  it("'Superset with…' groups with any exercise picked, not only the next one", async () => {
    const user = userEvent.setup();
    renderLogger([bench, curl, row]);
    await user.click(screen.getByRole("button", { name: "Barbell Bench Press options" }));
    await user.click(screen.getByRole("button", { name: "Superset with…" }));
    await user.click(screen.getByRole("checkbox", { name: /Seated Cable Row/ }));
    await user.click(screen.getByRole("button", { name: "Save superset" }));
    await waitFor(() => expect(supersetWith).toHaveBeenCalledWith({ id: "we-1", withIds: ["we-3"] }));
    expect(refresh).toHaveBeenCalled();
  });

  it("exercises already in this superset show ticked; Remove from superset is there too", async () => {
    const user = userEvent.setup();
    renderLogger([{ ...bench, supersetGroup: 1 }, { ...curl, supersetGroup: 1 }, row]);
    await user.click(screen.getByRole("button", { name: "Barbell Bench Press options" }));
    expect(screen.getByRole("button", { name: /Remove from superset/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Superset with…" }));
    const mine = screen.getByRole("checkbox", { name: /Dumbbell Curl/ }) as HTMLInputElement;
    expect(mine.checked && mine.disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Save superset" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("after a set, the next exercise in the superset scrolls into view with its next set focused", async () => {
    const user = userEvent.setup();
    renderLogger([{ ...bench, supersetGroup: 1 }, { ...curl, supersetGroup: 1 }]);
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Dumbbell Curl set 1 weight in kg")));
    await user.click(screen.getByRole("button", { name: "Save Dumbbell Curl set 1" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Barbell Bench Press set 2 weight in kg")));
  });

  it("doesn't move focus when superset auto-scroll is off", async () => {
    const user = userEvent.setup();
    renderLogger([{ ...bench, supersetGroup: 1 }, { ...curl, supersetGroup: 1 }], settingsWith({ supersetAutoScroll: false }));
    await user.click(screen.getByRole("button", { name: "Save Barbell Bench Press set 1" }));
    await screen.findByRole("button", { name: "Barbell Bench Press set 1 saved" });
    expect(document.activeElement).not.toBe(screen.getByLabelText("Dumbbell Curl set 1 weight in kg"));
  });
});

describe("warm-up rest", () => {
  it("is chosen in the rest options and saved with the rest time (Off = same as normal)", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: /^Rest: / }));
    expect(screen.getByRole("button", { name: "Warm-up rest off" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Warm-up rest 1 min" }));
    await user.click(screen.getByRole("button", { name: "Save rest time" }));
    await waitFor(() => expect(setRestTime).toHaveBeenCalledWith({ id: "we-1", restSeconds: 150, warmupRestSeconds: 60, remember: true }));
  });

  it("shows on the rest chip when set", () => {
    renderLogger([{ ...bench, warmupRestSeconds: 45 }]);
    expect(screen.getByRole("button", { name: /^Rest: 2:30 · W 45s$/ })).toBeTruthy();
  });
});

describe("pinned notes", () => {
  it("Pin note keeps the note for every workout with this exercise", async () => {
    const user = userEvent.setup();
    renderLogger([bench]);
    await user.click(screen.getByRole("button", { name: "Add notes here…" }));
    await user.type(screen.getByLabelText("Exercise note"), "Seat 4");
    await user.click(screen.getByRole("button", { name: "Pin note" }));
    await waitFor(() => expect(pinExerciseNote).toHaveBeenCalledWith({ id: "we-1", note: "Seat 4" }));
    expect(updateExerciseNote).not.toHaveBeenCalled();
  });

  it("a pinned note shows on the exercise and can be unpinned", async () => {
    const user = userEvent.setup();
    renderLogger([{ ...bench, pinnedNote: "Grip just outside the rings" }]);
    await user.click(screen.getByRole("button", { name: /^Pinned note: Grip just outside the rings/ }));
    await user.click(screen.getByRole("button", { name: "Unpin note" }));
    await waitFor(() => expect(pinExerciseNote).toHaveBeenCalledWith({ id: "we-1", note: null }));
  });
});
