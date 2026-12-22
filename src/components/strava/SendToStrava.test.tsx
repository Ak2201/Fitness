// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
const send = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/(app)/more/connections/actions", () => ({ sendWorkoutToStravaAction: (...a: unknown[]) => send(...a) }));

import { SendToStrava } from "./SendToStrava";

const W = "33333333-3333-4333-8333-333333333333";
beforeEach(() => {
  refresh.mockReset();
  send.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("SendToStrava", () => {
  it("sends only the workout id and then links to the activity", async () => {
    send.mockResolvedValue({ ok: true, activityId: 123 });
    render(<SendToStrava workoutId={W} activityId={null} canUpload autoUploading={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Send to Strava" }));
    await waitFor(() => expect(screen.getByRole("link", { name: /View on Strava/ })).toHaveProperty("href", "https://www.strava.com/activities/123"));
    expect(send).toHaveBeenCalledWith({ workoutId: W });
    expect(screen.queryByRole("button", { name: "Send to Strava" })).toBeNull();
  });

  it("shows the server's message when it can't send", async () => {
    send.mockResolvedValue({ ok: false, error: "Strava is busy right now. Try again in about 15 minutes." });
    render(<SendToStrava workoutId={W} activityId={null} canUpload autoUploading={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Send to Strava" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/busy/);
  });

  it("links straight away when it's already on Strava", () => {
    render(<SendToStrava workoutId={W} activityId={555} canUpload autoUploading={false} />);
    expect(screen.getByRole("link", { name: /View on Strava/ }).getAttribute("rel")).toContain("noopener");
  });

  it("while the background upload runs, re-checks instead of offering a second send, then offers it", async () => {
    vi.useFakeTimers();
    render(<SendToStrava workoutId={W} activityId={null} canUpload autoUploading />);
    expect(screen.getByText("Sending to Strava…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send to Strava" })).toBeNull();
    for (let i = 0; i < 3; i++) await act(async () => void vi.advanceTimersByTime(4000));
    expect(refresh).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("button", { name: "Send to Strava" })).toBeTruthy();
  });

  it("can't send without the upload permission", () => {
    render(<SendToStrava workoutId={W} activityId={null} canUpload={false} autoUploading={false} />);
    expect((screen.getByRole("button", { name: "Send to Strava" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
