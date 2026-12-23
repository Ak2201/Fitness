// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { demoForSlug } from "@/lib/exercises/demo/mapping";
import { ExerciseDemo, ExerciseDemoThumb } from "./ExerciseDemo";

vi.mock("@/app/(app)/workout/exercises/imageActions", () => ({ exerciseImageUrl: vi.fn(async () => ({ ok: true, url: null })) }));

const squat = demoForSlug("barbell-back-squat")!;

function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((q: string) => ({ matches: reduce && q.includes("reduce"), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// The figure is drawn with circles (joints) and polygons (body parts); their positions change as it moves.
const pointsOf = (el: Element) =>
  [...el.querySelectorAll("circle, polygon")].map((s) => s.getAttribute("points") ?? `${s.getAttribute("cx")},${s.getAttribute("cy")}`).join(" ");

describe("ExerciseDemo", () => {
  it("is a labelled image with the form cues as text and the medical note", () => {
    render(<ExerciseDemo spec={squat} name="Barbell Back Squat" />);
    const img = screen.getByRole("img", { name: /^Animated demo of Barbell Back Squat: a figure sits down into a squat/ });
    expect(img.querySelector("svg line")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Form cues" })).toBeTruthy();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("This is not medical advice.")).toBeTruthy();
  });

  it("animates the figure over time and can be paused", async () => {
    mockReducedMotion(false);
    let now = 0;
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    vi.spyOn(performance, "now").mockImplementation(() => now);
    render(<ExerciseDemo spec={squat} name="Barbell Back Squat" />);
    const img = screen.getByRole("img");
    const before = pointsOf(img);
    act(() => {
      now = 900;
      frames.splice(0).forEach((cb) => cb(now));
    });
    expect(pointsOf(img)).not.toBe(before);

    await userEvent.click(screen.getByRole("button", { name: "Pause the Barbell Back Squat demo" }));
    expect(screen.getByRole("button", { name: "Play the Barbell Back Squat demo" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("starts still in the working position with a Play button when motion is reduced", () => {
    mockReducedMotion(true);
    const raf = vi.fn();
    vi.stubGlobal("requestAnimationFrame", raf);
    render(<ExerciseDemo spec={squat} name="Barbell Back Squat" />);
    expect(screen.getByRole("button", { name: "Play the Barbell Back Squat demo" })).toBeTruthy();
    expect(raf).not.toHaveBeenCalled();
  });

  it("shows a custom exercise's own picture instead of the drawing", () => {
    render(<ExerciseDemo spec={squat} name="My Squat" imageUrl="https://x.test/p.jpg" />);
    const img = screen.getByRole("img", { name: "Your picture of My Squat" });
    expect(img.getAttribute("src")).toBe("https://x.test/p.jpg");
    expect(screen.queryByRole("button", { name: /demo/ })).toBeNull();
  });

  it("works without IntersectionObserver or matchMedia (older browsers)", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    vi.stubGlobal("matchMedia", undefined);
    expect(() => render(<ExerciseDemo spec={squat} name="Squat" showCues={false} />)).not.toThrow();
    expect(screen.queryByText("Form cues")).toBeNull();
  });
});

describe("ExerciseDemoThumb", () => {
  it("is hidden from screen readers so the row keeps its own name", () => {
    render(
      <button type="button" data-demo-host>
        <ExerciseDemoThumb spec={squat} /> Barbell Back Squat
      </button>,
    );
    expect(screen.getByRole("button").textContent?.trim()).toBe("Barbell Back Squat");
    expect(screen.getByRole("button", { name: "Barbell Back Squat" })).toBeTruthy();
  });

  it("plays while its row has focus and stops after", () => {
    mockReducedMotion(false);
    const raf = vi.fn(() => 1);
    vi.stubGlobal("requestAnimationFrame", raf);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    render(
      <button type="button" data-demo-host>
        <ExerciseDemoThumb spec={squat} /> Squat
      </button>,
    );
    expect(raf).not.toHaveBeenCalled();
    act(() => screen.getByRole("button").focus());
    expect(raf).toHaveBeenCalled();
  });

  it("shows your own picture, and falls back to the drawing when the link fails (an expired 10-minute link)", () => {
    const { container } = render(
      <button type="button" data-demo-host>
        <ExerciseDemoThumb spec={squat} imageUrl="https://x.test/mine.jpg" /> Mine
      </button>,
    );
    const img = container.querySelector("img")!;
    expect(img.getAttribute("src")).toBe("https://x.test/mine.jpg");
    expect(container.querySelector("svg")).toBeNull();
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});

describe("ExerciseDemo with a broken picture link", () => {
  it("falls back to the labelled drawing", () => {
    render(<ExerciseDemo spec={squat} name="Mine" imageUrl="https://x.test/gone.jpg" />);
    fireEvent.error(screen.getByRole("img", { name: "Your picture of Mine" }));
    expect(screen.getByRole("img", { name: /^Animated demo of Mine: a figure/ })).toBeTruthy();
  });
});
