// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tidyReview, WorkoutReview } from "./WorkoutReview";

const ID = "3f1e2d4c-5b6a-4789-8abc-def012345678";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("WorkoutReview", () => {
  it("explains that AI isn't set up instead of offering the button", () => {
    render(<WorkoutReview workoutId={ID} aiEnabled={false} />);
    expect(screen.getByText(/AI isn't set up yet/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ask coach about this workout" })).toBeNull();
  });

  it("sends only the workout id and shows the review with the disclaimer once", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ text: "Great squats today.\n\nAdd a rep next time. This is not medical advice." }) });
    vi.stubGlobal("fetch", fetchMock);
    render(<WorkoutReview workoutId={ID} aiEnabled />);
    fireEvent.click(screen.getByRole("button", { name: "Ask coach about this workout" }));
    await screen.findByText("Great squats today.");
    expect(fetchMock).toHaveBeenCalledWith("/api/ai/workout-review", expect.objectContaining({ method: "POST", body: JSON.stringify({ workoutId: ID }) }));
    expect(screen.getAllByText(/This is not medical advice\./)).toHaveLength(1);
  });

  it("shows the server's error and lets you try again", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "You've asked the coach a lot for now. Try again later." }) }));
    render(<WorkoutReview workoutId={ID} aiEnabled />);
    fireEvent.click(screen.getByRole("button", { name: "Ask coach about this workout" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/asked the coach a lot/);
    expect(screen.getByRole("button", { name: "Ask coach about this workout" })).toBeTruthy();
  });

  it("tidyReview drops the model's disclaimer and empty paragraphs", () => {
    expect(tidyReview("One.\n\n\nTwo. This is not medical advice.")).toEqual(["One.", "Two."]);
  });
});
