// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "fw_" + "k".repeat(43);
const openSeparateSession = vi.fn();
const createShortcutKey = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./separateSession", () => ({ openSeparateSession: (...a: unknown[]) => openSeparateSession(...a) }));
vi.mock("./actions", () => ({ createShortcutKey: (...a: unknown[]) => createShortcutKey(...a) }));

import { WatchShortcuts } from "./WatchShortcuts";

const writeText = vi.fn();
const assign = vi.fn();

beforeEach(() => {
  openSeparateSession.mockReset().mockResolvedValue({ accessToken: "a".repeat(40), refreshToken: "r".repeat(20) });
  createShortcutKey.mockReset().mockResolvedValue({ ok: true, key: KEY });
  writeText.mockReset().mockResolvedValue(undefined);
  assign.mockReset();
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  Object.defineProperty(window, "location", { value: { ...window.location, origin: "https://fitplan.example", assign }, configurable: true });
});
afterEach(cleanup);

async function setUp() {
  render(<WatchShortcuts email="me@example.test" />);
  fireEvent.change(screen.getByLabelText("Your password"), { target: { value: "secret-pass" } });
  fireEvent.click(screen.getByRole("button", { name: "Set up Watch Shortcuts" }));
  return screen.findByRole("link", { name: "Add FitPlan to my watch" });
}

describe("WatchShortcuts", () => {
  it("one tap copies the key, then opens the FitPlan Shortcut", async () => {
    const add = await setUp();
    expect(openSeparateSession).toHaveBeenCalledWith("me@example.test", "secret-pass");
    expect(createShortcutKey.mock.calls[0][0]).toMatchObject({ refreshToken: "r".repeat(20) });
    fireEvent.click(add);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("https://fitplan.example/shortcuts/FitPlan.shortcut"));
    expect(writeText).toHaveBeenCalledWith(KEY);
    expect(writeText.mock.invocationCallOrder[0]).toBeLessThan(assign.mock.invocationCallOrder[0]);
    expect(screen.getByRole("status").textContent).toContain("Key copied");
  });

  it("if copying fails it doesn't open Shortcuts without the key, and offers the key to copy by hand", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    const add = await setUp();
    fireEvent.click(add);
    expect((await screen.findByRole("alert")).textContent).toMatch(/press and hold it below/);
    expect(assign).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Watch key").textContent).toContain(KEY);
  });

  it("a wrong password says so and makes no key", async () => {
    openSeparateSession.mockResolvedValue(null);
    render(<WatchShortcuts email="me@example.test" />);
    fireEvent.change(screen.getByLabelText("Your password"), { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Set up Watch Shortcuts" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/password didn't work/);
    expect(createShortcutKey).not.toHaveBeenCalled();
  });
});
