// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/dashboard";
let open: { id: string; name: string; started_at: string } | null = null;
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({ select: () => ({ is: () => ({ maybeSingle: async () => ({ data: open, error: null }) }) }) }),
  }),
}));

const { ActiveWorkoutBar } = await import("./ActiveWorkoutBar");
const { saveRest } = await import("@/lib/workouts/restStore");
const W = "44444444-4444-4444-8444-444444444444";

beforeEach(() => {
  pathname = "/dashboard";
  open = { id: W, name: "Legs", started_at: new Date(Date.now() - 125_000).toISOString() };
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("ActiveWorkoutBar", () => {
  it("shows the open workout with its time and rest, linking back to it", async () => {
    saveRest(W, { endsAt: Date.now() + 45_000, totalSeconds: 60 });
    render(<ActiveWorkoutBar />);
    const link = await screen.findByRole("link", { name: "Resume Legs (workout in progress)" });
    expect(link.getAttribute("href")).toBe(`/workout/log/${W}`);
    expect(link.textContent).toMatch(/2:0\d/);
    expect(link.textContent).toMatch(/rest 4\ds/);
    expect(link.textContent).toContain("Resume");
    // The page reserves room for the bar through this marker (bottom stack contract in globals.css).
    expect(link.closest("[data-dock]")).not.toBeNull();
  });

  it("is hidden on the workout screen itself and when nothing is open", async () => {
    pathname = `/workout/log/${W}`;
    const { unmount } = render(<ActiveWorkoutBar />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("link")).toBeNull();
    expect(document.querySelector("[data-dock]")).toBeNull();
    unmount();
    pathname = "/food";
    open = null;
    render(<ActiveWorkoutBar />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("link")).toBeNull();
  });
});
