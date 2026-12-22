// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createRoutineShare = vi.fn();
const stopRoutineShare = vi.fn();
vi.mock("../share-actions", () => ({ createRoutineShare: (...a: unknown[]) => createRoutineShare(...a), stopRoutineShare: (...a: unknown[]) => stopRoutineShare(...a) }));
const { ShareLinkControls } = await import("./ShareLinkControls");

const ID = "33333333-3333-4333-8333-333333333333";
const PATH = `/r/fr_${"d".repeat(43)}`;

afterEach(cleanup);
beforeEach(() => {
  createRoutineShare.mockReset().mockResolvedValue({ ok: true, path: PATH });
  stopRoutineShare.mockReset().mockResolvedValue({ ok: true });
});

const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

describe("ShareLinkControls", () => {
  it("makes a link and shows it once with a copy button", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ShareLinkControls routineId={ID} initiallyShared={false} />);
    await click("Share link");
    expect(createRoutineShare).toHaveBeenCalledWith({ routineId: ID });
    const field = screen.getByLabelText("Share link") as HTMLInputElement;
    expect(field.value).toBe(`${window.location.origin}${PATH}`);
    expect(field.readOnly).toBe(true);
    await click("Copy link");
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}${PATH}`);
    expect(screen.getByText("Link copied.")).toBeTruthy();
  });

  it("on a later visit offers a new link and stop sharing, but no link to copy", async () => {
    render(<ShareLinkControls routineId={ID} initiallyShared />);
    expect(screen.queryByLabelText("Share link")).toBeNull();
    expect(screen.getByRole("button", { name: "New link" })).toBeTruthy();
    await click("Stop sharing");
    expect(stopRoutineShare).toHaveBeenCalledWith({ routineId: ID });
    expect(screen.getByText("Sharing stopped. The link no longer works.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Share link" })).toBeTruthy();
  });

  it("shows the server's error", async () => {
    createRoutineShare.mockResolvedValue({ ok: false, error: "That routine no longer exists." });
    render(<ShareLinkControls routineId={ID} initiallyShared={false} />);
    await click("Share link");
    expect(screen.getByText("That routine no longer exists.")).toBeTruthy();
    expect(screen.queryByLabelText("Share link")).toBeNull();
  });
});
