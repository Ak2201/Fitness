// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
let pathname = "/dashboard";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }), usePathname: () => pathname }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { HealthAutoSync } from "./HealthAutoSync";
import { HealthSyncCard } from "./HealthSyncCard";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";
let href = "";

function setDevice({ ua = IPHONE, standalone = true } = {}) {
  Object.defineProperty(navigator, "userAgent", { value: ua, configurable: true });
  Object.defineProperty(navigator, "standalone", { value: standalone, configurable: true });
  window.matchMedia = vi.fn(() => ({ matches: false }) as unknown as MediaQueryList);
}
function setVisible(v: boolean) {
  Object.defineProperty(document, "visibilityState", { value: v ? "visible" : "hidden", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  localStorage.clear();
  refresh.mockReset();
  pathname = "/dashboard";
  href = "";
  Object.defineProperty(window, "location", { value: { set href(v: string) { href = v; }, get href() { return href; } }, configurable: true });
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  setDevice();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("HealthSyncCard", () => {
  const status = { lastSyncedAt: null, today: { activeKcal: 612.4, steps: 9812 }, workoutsToday: 1 };

  it("shows today's numbers and runs the shortcut on Sync now", () => {
    render(<HealthSyncCard status={status} />);
    expect(screen.getByText(/Not synced yet/)).toBeTruthy();
    expect(screen.getByText("9,812")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /sync now/i }));
    expect(href).toBe("shortcuts://run-shortcut?name=FitPlan%20Sync");
    expect(JSON.parse(localStorage.getItem("fitplan.healthSync")!).lastRunAt).toEqual(expect.any(Number));
  });

  it("saves the open-the-app setting on this device", () => {
    render(<HealthSyncCard status={status} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /sync when i open the app/i }));
    expect(JSON.parse(localStorage.getItem("fitplan.healthSync")!).auto).toBe(true);
  });

  it("explains it runs on the iPhone when opened elsewhere", () => {
    setDevice({ ua: "Mozilla/5.0 (Windows NT 10.0)" });
    render(<HealthSyncCard status={status} />);
    expect(screen.queryByRole("button", { name: /sync now/i })).toBeNull();
    expect(screen.getByText(/Syncing runs on your iPhone/)).toBeTruthy();
  });
});

describe("HealthAutoSync", () => {
  it("does nothing until turned on", () => {
    render(<HealthAutoSync />);
    act(() => void vi.advanceTimersByTime(2000));
    expect(href).toBe("");
  });

  it("runs the shortcut when the home-screen app opens, then refreshes on return", () => {
    localStorage.setItem("fitplan.healthSync", JSON.stringify({ auto: true }));
    render(<HealthAutoSync />);
    act(() => void vi.advanceTimersByTime(2000));
    expect(href).toBe("shortcuts://run-shortcut?name=FitPlan%20Sync");
    href = "";
    act(() => setVisible(false));
    act(() => setVisible(true));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(href).toBe(""); // not again within 3 hours
  });

  it("never interrupts a workout in progress", () => {
    localStorage.setItem("fitplan.healthSync", JSON.stringify({ auto: true }));
    pathname = "/workout/log/0b5c";
    render(<HealthAutoSync />);
    act(() => void vi.advanceTimersByTime(2000));
    expect(href).toBe("");
  });

  it("only in the home-screen app, not a Safari tab", () => {
    localStorage.setItem("fitplan.healthSync", JSON.stringify({ auto: true }));
    setDevice({ standalone: false });
    render(<HealthAutoSync />);
    act(() => void vi.advanceTimersByTime(2000));
    expect(href).toBe("");
  });
});
