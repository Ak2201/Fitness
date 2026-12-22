// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/dashboard";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { QuickLog } = await import("./QuickLog");
const { NavList } = await import("./NavList");

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});
beforeEach(() => {
  pathname = "/dashboard";
});
afterEach(cleanup);

const LINKS: [string, string][] = [
  ["Food Search, scan or quick add", "/food/add"],
  ["Water Add a glass", "/food#water-h"],
  ["Weight Today's weigh-in", "/progress#weight-h"],
  ["Workout Start or resume", "/workout"],
  ["Activity Cardio, sport, steps", "/activity"],
  ["Measurements & photos Tape and progress photos", "/progress/body"],
];

describe("QuickLog", () => {
  it("opens a sheet titled Log with the six logging links, and closes when one is followed", () => {
    render(<QuickLog variant="fab" />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open quick log" }));
    const dialog = screen.getByRole("dialog", { name: "Log" });
    const links = within(dialog).getAllByRole("link");
    expect(links.map((a) => [a.textContent!.replace(/([a-z])([A-Z])/g, "$1 $2"), a.getAttribute("href")])).toEqual(LINKS);
    // A click on a link is a navigation jsdom cannot do; stop it there and check the sheet closed.
    links[0].addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(links[0]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("floats only on Today and Progress", () => {
    for (const [path, shown] of [
      ["/dashboard", true],
      ["/progress", true],
      ["/progress/body", false],
      ["/food", false],
      ["/workout", false],
      ["/workout/log/abc", false],
      ["/more", false],
    ] as const) {
      pathname = path;
      render(<QuickLog variant="fab" />);
      expect(screen.queryAllByRole("button", { name: "Open quick log" }).length, path).toBe(shown ? 1 : 0);
      cleanup();
    }
  });

  it("is a Log button in the desktop sidebar on every page, and is never named Quick add", () => {
    pathname = "/food";
    render(<QuickLog variant="sidebar" />);
    const button = screen.getByRole("button", { name: "Log" });
    expect(screen.queryByRole("button", { name: /quick add/i })).toBeNull();
    fireEvent.click(button);
    expect(within(screen.getByRole("dialog", { name: "Log" })).getAllByRole("link")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("NavList", () => {
  it("keeps the five tabs, their links and the current-page mark", () => {
    render(<NavList variant="tabs" pathname="/food/2026-12-01" />);
    const links = screen.getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Today", "/dashboard"],
      ["Food", "/food"],
      ["Workout", "/workout"],
      ["Progress", "/progress"],
      ["More", "/more"],
    ]);
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual([null, "page", null, null, null]);
    cleanup();
    render(<NavList variant="sidebar" pathname={null} />);
    expect(screen.getAllByRole("link").every((a) => a.getAttribute("aria-current") === null)).toBe(true);
  });
});
