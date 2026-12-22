// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const setAuto = vi.fn();
const disconnect = vi.fn();
vi.mock("./actions", () => ({
  setStravaAutoUploadAction: (...a: unknown[]) => setAuto(...a),
  disconnectStravaAction: (...a: unknown[]) => disconnect(...a),
}));

import { StravaConnection } from "./StravaConnection";

const connection = { athleteId: 7, autoUpload: false, canUpload: true, canRead: true, connectedAt: "2026-12-01T00:00:00Z" };
beforeEach(() => {
  setAuto.mockReset().mockResolvedValue({ ok: true });
  disconnect.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("StravaConnection", () => {
  it("before connecting: a plain link to the connect route and what will be sent", () => {
    render(<StravaConnection connection={null} />);
    expect(screen.getByRole("link", { name: "Connect Strava" }).getAttribute("href")).toBe("/api/strava/connect");
    expect(screen.getByText(/Never your body weight, food/)).toBeTruthy();
  });

  it("switches auto-upload on and undoes the switch when the server refuses", async () => {
    render(<StravaConnection connection={connection} />);
    const sw = screen.getByRole("switch", { name: /Send workouts automatically/ }) as HTMLInputElement;
    fireEvent.click(sw);
    await waitFor(() => expect(setAuto).toHaveBeenCalledWith({ on: true }));
    expect(sw.checked).toBe(true);
    setAuto.mockResolvedValue({ ok: false, error: "Couldn't save that. Please try again." });
    fireEvent.click(sw);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Couldn't save/);
    expect(sw.checked).toBe(true);
  });

  it("asks before disconnecting", async () => {
    render(<StravaConnection connection={connection} />);
    fireEvent.click(screen.getByRole("button", { name: "Disconnect Strava" }));
    expect(screen.getByRole("alertdialog").textContent).toMatch(/Activities already on Strava stay there/);
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    await waitFor(() => expect(disconnect).toHaveBeenCalledTimes(1));
  });
});
