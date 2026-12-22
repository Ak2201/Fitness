// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryExercise } from "@/lib/workouts/csvImportMatch";
import type { TrackingType } from "@/lib/workouts/tracking";

const createImportExercises = vi.fn();
const importWorkoutBatch = vi.fn();
const undoImport = vi.fn();
vi.mock("./actions", () => ({
  createImportExercises: (...a: unknown[]) => createImportExercises(...a),
  importWorkoutBatch: (...a: unknown[]) => importWorkoutBatch(...a),
  undoImport: (...a: unknown[]) => undoImport(...a),
}));

import { ImportFlow } from "./ImportFlow";

const ex = (slug: string, name: string, trackingType: TrackingType = "weight_reps"): LibraryExercise => ({ slug, name, trackingType });
const LIBRARY: LibraryExercise[] = [
  ex("barbell-bench-press", "Barbell Bench Press"),
  ex("dumbbell-lateral-raise", "Dumbbell Lateral Raise"),
  ex("cable-triceps-pushdown", "Cable Triceps Pushdown"),
  ex("plank", "Plank", "duration"),
  ex("outdoor-run", "Outdoor Run", "distance_duration"),
  ex("barbell-back-squat", "Barbell Back Squat"),
  ex("leg-extension", "Leg Extension"),
  ex("pull-up", "Pull-Up", "bodyweight_reps"),
];
const csv = (name: string) => readFileSync(join(__dirname, "../../../../../lib/workouts/__fixtures__", name), "utf8");

beforeEach(() => {
  createImportExercises.mockReset().mockResolvedValue({ ok: true, slugs: { "Zercher Carry Thing": "custom-0123456789" } });
  importWorkoutBatch.mockReset().mockImplementation(async ({ workouts }: { workouts: { exercises: { sets: unknown[] }[] }[] }) => ({
    ok: true,
    workouts: workouts.length,
    sets: workouts.reduce((n, w) => n + w.exercises.reduce((m, e) => m + e.sets.length, 0), 0),
    alreadyThere: 0,
    future: 0,
    invalidSets: 0,
  }));
  undoImport.mockReset().mockResolvedValue({ ok: true, deleted: 2 });
});
afterEach(cleanup);

// jsdom's File has no text(); browsers do.
const csvFile = (text: string, name: string) => Object.assign(new File([text], name, { type: "text/csv" }), { text: async () => text });

async function choose(text: string, name = "export.csv") {
  render(<ImportFlow library={LIBRARY} custom={[]} units={{ weight: "kg", distance: "km" }} timeZone="Asia/Kolkata" />);
  const file = csvFile(text, name);
  fireEvent.change(screen.getByLabelText(/Choose CSV file/), { target: { files: [file] } });
  await screen.findByRole("heading", { name: "Match your exercises" });
}

describe("ImportFlow", () => {
  it("reads the file in the browser, asks about unmatched names, and imports in batches with one batch id", async () => {
    await choose(csv("workout-sets.csv"));
    expect(screen.getByText("No match found")).toBeTruthy();
    const select = screen.getByLabelText("Exercise for Zercher Carry Thing") as HTMLSelectElement;
    expect(select.value).toBe("custom");
    expect((screen.getByLabelText("Exercise for Bench Press (Barbell)") as HTMLSelectElement).value).toBe("slug:barbell-bench-press");

    const preview = screen.getByRole("region", { name: "Ready to import" });
    expect(within(preview).getByText("2", { selector: "*" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Import 2 workouts" }));

    await screen.findByRole("heading", { name: "Import finished" });
    expect(createImportExercises).toHaveBeenCalledWith({
      exercises: [expect.objectContaining({ name: "Zercher Carry Thing", trackingType: "weight_distance" })],
    });
    const [{ batchId, workouts }] = importWorkoutBatch.mock.calls[0] as [{ batchId: string; workouts: { exercises: { slug: string }[] }[] }];
    expect(batchId).toMatch(/^[0-9a-f-]{36}$/);
    expect(workouts[0].exercises.map((e) => e.slug)).toContain("custom-0123456789");

    fireEvent.click(screen.getByRole("button", { name: /Undo this import/ }));
    await screen.findByRole("heading", { name: "Import undone" });
    expect(undoImport).toHaveBeenCalledWith({ batchId });
  });

  it("skipping a name leaves its sets out and creates nothing", async () => {
    await choose(csv("workout-sets.csv"));
    fireEvent.change(screen.getByLabelText("Exercise for Zercher Carry Thing"), { target: { value: "skip" } });
    expect(screen.getByText(/1 set left out/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Import 2 workouts" }));
    await screen.findByRole("heading", { name: "Import finished" });
    expect(createImportExercises).not.toHaveBeenCalled();
  });

  it("asks for the weight unit when the file doesn't say", async () => {
    await choose(csv("workout-sets-semicolon.csv"));
    expect(screen.getByRole("radiogroup", { name: "Weights in this file are in" })).toBeTruthy();
  });

  it("explains a file it can't read", async () => {
    render(<ImportFlow library={LIBRARY} custom={[]} units={{ weight: "kg", distance: "km" }} timeZone={null} />);
    fireEvent.change(screen.getByLabelText(/Choose CSV file/), { target: { files: [csvFile("Date,Food\n2024-01-01,Rice", "food.csv")] } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't find workout columns/);
  });

  it("stops on a failed part and can try again with the same batch id", async () => {
    importWorkoutBatch.mockResolvedValueOnce({ ok: false, error: "Couldn't save these workouts." });
    await choose(csv("workout-sets.csv"));
    fireEvent.click(screen.getByRole("button", { name: "Import 2 workouts" }));
    await screen.findByRole("heading", { name: "Import stopped" });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(importWorkoutBatch).toHaveBeenCalledTimes(2));
    await screen.findByRole("heading", { name: "Import finished" });
    const ids = importWorkoutBatch.mock.calls.map(([a]) => (a as { batchId: string }).batchId);
    expect(ids[0]).toBe(ids[1]);
  });
});
