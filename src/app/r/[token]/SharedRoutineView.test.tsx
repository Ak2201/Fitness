// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { emptyRoutineSet } from "@/lib/workouts/routines";
import type { SharedRoutine } from "@/lib/workouts/routineShare";
import { SharedRoutineView } from "./SharedRoutineView";

afterEach(cleanup);

const TOKEN = `fr_${"c".repeat(43)}`;
const routine: SharedRoutine = {
  name: "Friend's legs",
  notes: "Slow on the way down",
  exercises: [
    { exerciseSlug: "barbell-back-squat", exerciseName: "Barbell Back Squat", isCustom: false, supersetGroup: null, restSeconds: 180, notes: null, sets: [{ ...emptyRoutineSet(), weightKg: 100, reps: 5 }, { ...emptyRoutineSet(), repMin: 8, repMax: 10 }] },
    { exerciseSlug: "custom-abcdef0123", exerciseName: "Sled push", isCustom: true, supersetGroup: null, restSeconds: 0, notes: null, sets: [{ ...emptyRoutineSet(), weightKg: 50, distanceM: 20 }] },
  ],
};
const KG = { weight: "kg", distance: "km" } as const;

describe("SharedRoutineView", () => {
  it("shows the routine read-only with a log-in link back to this page when signed out", () => {
    render(<SharedRoutineView result={{ state: "ok", routine }} token={TOKEN} signedIn={false} units={KG} saveButton={<button>Save to my routines</button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "Friend's legs" })).toBeTruthy();
    expect(screen.getByText("2 exercises · 3 sets")).toBeTruthy();
    expect(screen.getByText("Slow on the way down")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Barbell Back Squat" })).toBeTruthy();
    expect(screen.getByText("100 kg × 5")).toBeTruthy();
    expect(screen.getByText("8–10 reps")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Sled push" })).toBeTruthy();
    expect(screen.getByText(/20 m/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Log in to save it" }).getAttribute("href")).toBe(`/login?next=${encodeURIComponent(`/r/${TOKEN}`)}`);
    expect(screen.queryByRole("button", { name: "Save to my routines" })).toBeNull();
    expect(screen.getByText(/This is not medical advice\./)).toBeTruthy();
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  });

  it("shows the save button instead when signed in, in the viewer's units", () => {
    render(<SharedRoutineView result={{ state: "ok", routine }} token={TOKEN} signedIn units={{ weight: "lb", distance: "mi" }} saveButton={<button>Save to my routines</button>} />);
    expect(screen.getByRole("button", { name: "Save to my routines" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Log in to save it" })).toBeNull();
    expect(screen.getByText(/220(\.\d+)? lb × 5/)).toBeTruthy();
  });

  it("says a missing, revoked or malformed link no longer works", () => {
    render(<SharedRoutineView result={{ state: "missing" }} token="whatever" signedIn={false} units={KG} />);
    expect(screen.getByRole("heading", { level: 1, name: "Shared routine" })).toBeTruthy();
    expect(screen.getByText(/This link no longer works/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Log in to save it" })).toBeNull();
  });

  it("shows a try-again message when loading failed", () => {
    render(<SharedRoutineView result={{ state: "error" }} token={TOKEN} signedIn units={KG} saveButton={<button>Save to my routines</button>} />);
    expect(screen.getByText(/Couldn't load this routine/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save to my routines" })).toBeNull();
  });
});
