// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FastingCardView } from "@/components/food/FastingCardView";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const startFast = vi.fn(async (input: unknown) => (input ? { ok: true as const } : { ok: false as const, error: "x" }));
const endFast = vi.fn(async (input: unknown) => (input ? { ok: true as const } : { ok: false as const, error: "x" }));
vi.mock("@/app/(app)/food/fasting/actions", () => ({ startFast, endFast, editFast: vi.fn(), deleteFast: vi.fn() }));

const { FastingTimer } = await import("./FastingTimer");

const NOW = new Date("2026-12-22T12:00:00.000Z");
const H = 3_600_000;
const ago = (h: number) => new Date(NOW.getTime() - h * H).toISOString();
const running = { id: "f1", startedAt: ago(13), endedAt: null, goalHours: 16 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(NOW);
  startFast.mockClear();
  endFast.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("FastingCardView", () => {
  it("links to start a fast when none is running", () => {
    render(<FastingCardView running={null} />);
    expect(screen.getByRole("link", { name: /start a fast/i }).getAttribute("href")).toBe("/food/fasting");
  });

  it("shows the live time, what's left and the stage, and ticks each second", () => {
    render(<FastingCardView running={running} />);
    expect(screen.getByRole("timer").textContent).toBe("13:00:00");
    expect(screen.getByText(/Fat-burning zone starting · 3 h to go/)).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole("timer").textContent).toBe("13:00:05");
  });

  it("renders a placeholder on the server, so hydration never mismatches", () => {
    const html = renderToString(<FastingCardView running={running} />);
    expect(html).toContain("--:--:--");
    expect(html).not.toContain("13:00:00");
  });

  it("says when the goal is reached", () => {
    render(<FastingCardView running={{ ...running, startedAt: ago(17) }} />);
    expect(screen.getByText(/Fasting goal reached/)).toBeTruthy();
    expect(screen.getByText(/\+1 h/)).toBeTruthy();
  });
});

describe("FastingTimer", () => {
  const base = { history: [], streak: 0, summary: { completed: 0, longestMs: 0 }, ageYears: 30 };

  it("starts a 16:8 fast by default, and flags long custom goals without blocking them", async () => {
    render(<FastingTimer {...base} running={null} />);
    expect(screen.getByText("This is not medical advice.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^16:8/ }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "36" } });
    expect(screen.getByText("Long fast: talk to a doctor first.")).toBeTruthy();
    const start = screen.getByRole("button", { name: /Start 36 h fast/ }) as HTMLButtonElement;
    expect(start.disabled).toBe(false);
    await act(async () => {
      fireEvent.click(start);
    });
    expect(startFast).toHaveBeenCalledWith({ goalHours: 36 });
  });

  it("flags under-18s", () => {
    render(<FastingTimer {...base} ageYears={16} running={null} />);
    expect(screen.getByText("Fasting isn't recommended under 18.")).toBeTruthy();
  });

  it("shows a running fast with its stage and lets you end it", async () => {
    render(<FastingTimer {...base} running={running} />);
    expect(screen.getByRole("timer").textContent).toBe("13:00:00");
    expect(screen.getByText("Fat-burning zone starting")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "End fast early" }));
    });
    expect(endFast).toHaveBeenCalledWith({ id: "f1" });
  });

  it("lets you edit or delete the running fast (the way out of one left running too long)", () => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    render(<FastingTimer {...base} running={running} />);
    fireEvent.click(screen.getByRole("button", { name: "Edit times or delete" }));
    expect(screen.getByLabelText("Started")).toBeTruthy();
    expect((screen.getByLabelText("Ended") as HTMLInputElement).value).toBe("");
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: /Delete fast/ })).toBeTruthy();
  });

  it("lists past fasts with whether the goal was reached, and the streak", () => {
    const history = [
      { id: "a", startedAt: ago(40), endedAt: ago(23), goalHours: 16 },
      { id: "b", startedAt: ago(70), endedAt: ago(60), goalHours: 16 },
    ];
    render(<FastingTimer {...base} running={null} history={history} streak={1} summary={{ completed: 1, longestMs: 17 * H }} />);
    expect(screen.getByText(/Goal reached/)).toBeTruthy();
    expect(screen.getByText(/Ended early/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Edit this fast" })).toHaveLength(2);
    expect(screen.getByText("17 h", { selector: "dd" })).toBeTruthy();
  });
});
