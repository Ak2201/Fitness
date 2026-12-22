// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_BESTS } from "@/lib/workouts/records";
import type { HistoryItem } from "@/lib/workouts/queries";
import type { LoggerExercise } from "@/lib/workouts/viewModel";

const finishWorkout = vi.fn();
const updateWorkoutDetails = vi.fn();
vi.mock("@/app/(app)/workout/actions", () => ({
  saveSet: vi.fn().mockResolvedValue({ ok: true, id: "s" }),
  deleteSet: vi.fn(),
  finishWorkout: (...a: unknown[]) => finishWorkout(...a),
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
vi.mock("@/app/(app)/workout/history/actions", () => ({
  updateWorkoutDetails: (...a: unknown[]) => updateWorkoutDetails(...a),
  deleteWorkout: vi.fn(),
}));
const loadWorkoutsAtPlace = vi.fn();
vi.mock("@/app/(app)/workout/history/placeActions", () => ({ loadWorkoutsAtPlace: (...a: unknown[]) => loadWorkoutsAtPlace(...a) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const { WorkoutLogger } = await import("./WorkoutLogger");
const { WorkoutEditor } = await import("./WorkoutEditor");
const { HistoryPlaceFilter } = await import("./HistoryPlaceFilter");
const store = await import("@/lib/offline/store");

const WORKOUT = "22222222-2222-4222-8222-222222222222";
const bench: LoggerExercise = {
  id: "we-1",
  slug: "barbell-bench-press",
  name: "Barbell Bench Press",
  equipment: "barbell",
  trackingType: "weight_reps",
  position: 1,
  targetSets: 1,
  repMin: 6,
  repMax: 10,
  restSeconds: 150,
  supersetGroup: null,
  notes: null,
  targets: [{ setNumber: 1, weightKg: 60, reps: 8 }],
  reason: "add_reps",
  explanation: "",
  previous: [],
  lastDate: null,
  bests: EMPTY_BESTS,
  saved: [],
};

beforeEach(async () => {
  await store.clearQueue();
  finishWorkout.mockReset().mockResolvedValue({ ok: false, error: "Log at least one set, or discard this workout." });
  updateWorkoutDetails.mockReset().mockResolvedValue({ ok: true, id: WORKOUT });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("Where on the finish sheet", () => {
  it("offers recent places as chips and sends the chosen one", async () => {
    const user = userEvent.setup();
    render(<WorkoutLogger workoutId={WORKOUT} name="Upper A" isDeload={false} exercises={[bench]} recentPlaces={["Home gym", "Iron Works"]} />);
    await user.click(screen.getByRole("button", { name: "Finish" }));
    const sheet = within(screen.getByRole("dialog"));
    const chips = within(sheet.getByRole("group", { name: "Recent places" }));
    await user.click(chips.getByRole("button", { name: "Iron Works" }));
    expect((sheet.getByLabelText(/Where/) as HTMLInputElement).value).toBe("Iron Works");
    expect(chips.getByRole("button", { name: "Iron Works" }).getAttribute("aria-pressed")).toBe("true");
    await user.click(sheet.getByRole("button", { name: "Finish workout" }));
    await waitFor(() => expect(finishWorkout).toHaveBeenCalledWith({ workoutId: WORKOUT, notes: "", name: "Upper A", place: "Iron Works" }));
  });

  it("leaves the place out when nothing is typed", async () => {
    const user = userEvent.setup();
    render(<WorkoutLogger workoutId={WORKOUT} name="Upper A" isDeload={false} exercises={[bench]} />);
    await user.click(screen.getByRole("button", { name: "Finish" }));
    const sheet = within(screen.getByRole("dialog"));
    expect(sheet.queryByRole("group", { name: "Recent places" })).toBeNull();
    await user.click(sheet.getByRole("button", { name: "Finish workout" }));
    await waitFor(() => expect(finishWorkout).toHaveBeenCalledWith({ workoutId: WORKOUT, notes: "", name: "Upper A" }));
  });
});

describe("Where in Edit workout", () => {
  const details = { name: "Push", notes: "", date: "2027-01-20", startTime: "09:00", durationMinutes: 65, today: "2027-01-26", place: "Home gym", recentPlaces: ["Home gym", "Park"] };

  it("clears the place when emptied", async () => {
    const user = userEvent.setup();
    render(<WorkoutEditor workoutId={WORKOUT} details={details} exercises={[]} />);
    const field = screen.getByLabelText(/Where/) as HTMLInputElement;
    expect(field.value).toBe("Home gym");
    await user.clear(field);
    await user.click(screen.getByRole("button", { name: /^Save/ }));
    await waitFor(() => expect(updateWorkoutDetails).toHaveBeenCalledWith(expect.objectContaining({ place: "" })));
  });

  it("shows the server's place error next to the field", async () => {
    updateWorkoutDetails.mockResolvedValue({ ok: false, error: "Keep the place under 60 characters", fieldErrors: { place: "Keep the place under 60 characters" } });
    const user = userEvent.setup();
    render(<WorkoutEditor workoutId={WORKOUT} details={details} exercises={[]} />);
    await user.click(screen.getByRole("button", { name: "Park" }));
    await user.click(screen.getByRole("button", { name: /^Save/ }));
    await waitFor(() => expect(updateWorkoutDetails).toHaveBeenCalledWith(expect.objectContaining({ place: "Park" })));
    expect((await screen.findAllByText("Keep the place under 60 characters")).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/Where/).getAttribute("aria-invalid")).toBe("true");
  });
});

describe("HistoryPlaceFilter", () => {
  const item = (id: string, name: string, place: string | null, performedOn = "2027-01-20"): HistoryItem => ({
    id,
    name,
    performedOn,
    durationSeconds: 3600,
    setsDone: 10,
    volumeKg: 1000,
    exercises: [],
    place,
  });
  const items = [item("1", "Push", "Home gym"), item("2", "Pull", "Park"), item("3", "Legs", null)];
  const units = { weight: "kg", distance: "km" } as const;
  const names = () => screen.queryAllByRole("link").map((l) => l.textContent);
  beforeEach(() => loadWorkoutsAtPlace.mockReset());

  it("shows the month by default and every workout at a place across history when one is chosen", async () => {
    const user = userEvent.setup();
    loadWorkoutsAtPlace.mockResolvedValue({ ok: true, items: [item("1", "Push", "Home gym"), item("9", "Old push", "Home gym", "2025-03-04")], hasMore: false });
    render(<HistoryPlaceFilter items={items} places={["Home gym", "Park", "Hotel"]} units={units} />);
    expect(screen.getAllByRole("link")).toHaveLength(3);
    const group = within(screen.getByRole("group", { name: "Filter by place" }));
    // Places come from all history, not just this month.
    expect(group.getByRole("button", { name: "Hotel" })).toBeTruthy();
    await user.click(group.getByRole("button", { name: "Home gym" }));
    expect(loadWorkoutsAtPlace).toHaveBeenCalledWith({ place: "Home gym", offset: 0 });
    await waitFor(() => expect(names()).toEqual([expect.stringContaining("Push"), expect.stringContaining("Old push")]));
    // Dates carry the year and use fixed words.
    expect(screen.getByText("Tue, 4 Mar 2025")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("2 workouts at Home gym");
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    await user.click(group.getByRole("button", { name: "All places" }));
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("pages with Show more, 30 at a time", async () => {
    const user = userEvent.setup();
    const page1 = Array.from({ length: 30 }, (_, i) => item(`a${i}`, `W${i}`, "Park"));
    loadWorkoutsAtPlace.mockResolvedValueOnce({ ok: true, items: page1, hasMore: true }).mockResolvedValueOnce({ ok: true, items: [item("b", "Last", "Park")], hasMore: false });
    render(<HistoryPlaceFilter items={items} places={["Park"]} units={units} />);
    await user.click(screen.getByRole("button", { name: "Park" }));
    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(30));
    expect(screen.getByRole("status").textContent).toBe("Showing the latest 30 workouts at Park");
    await user.click(screen.getByRole("button", { name: "Show more" }));
    expect(loadWorkoutsAtPlace).toHaveBeenLastCalledWith({ place: "Park", offset: 30 });
    await waitFor(() => expect(screen.getAllByRole("link")).toHaveLength(31));
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("drops an answer for a place that is no longer chosen", async () => {
    const user = userEvent.setup();
    let finishSlow: (v: unknown) => void = () => {};
    loadWorkoutsAtPlace
      .mockReturnValueOnce(new Promise((r) => (finishSlow = r)))
      .mockResolvedValueOnce({ ok: true, items: [item("p", "Park run", "Park")], hasMore: false });
    render(<HistoryPlaceFilter items={items} places={["Home gym", "Park"]} units={units} />);
    await user.click(screen.getByRole("button", { name: "Home gym" }));
    await user.click(screen.getByRole("button", { name: "Park" }));
    await waitFor(() => expect(names()).toEqual([expect.stringContaining("Park run")]));
    finishSlow({ ok: true, items: [item("h", "Gym day", "Home gym")], hasMore: false });
    await new Promise((r) => setTimeout(r, 0));
    expect(names()).toEqual([expect.stringContaining("Park run")]);
  });

  it("shows an error with Try again", async () => {
    const user = userEvent.setup();
    loadWorkoutsAtPlace.mockResolvedValueOnce({ ok: false, error: "Couldn't load those workouts. Please try again." }).mockResolvedValueOnce({ ok: true, items: [], hasMore: false });
    render(<HistoryPlaceFilter items={items} places={["Park"]} units={units} />);
    await user.click(screen.getByRole("button", { name: "Park" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No finished workouts at this place.")).toBeTruthy();
  });

  it("offers the filter even when the month is empty", () => {
    render(<HistoryPlaceFilter items={[]} places={["Park"]} units={units} empty={<p>Nothing this month</p>} />);
    expect(screen.getByRole("group", { name: "Filter by place" })).toBeTruthy();
    expect(screen.getByText("Nothing this month")).toBeTruthy();
  });

  it("is just the list when the user has no places", () => {
    render(<HistoryPlaceFilter items={[item("3", "Legs", null)]} places={[]} units={units} />);
    expect(screen.queryByRole("group", { name: "Filter by place" })).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});
