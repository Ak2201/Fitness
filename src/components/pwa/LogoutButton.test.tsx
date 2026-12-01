// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { QueuedSet } from "@/lib/offline/outbox";

const saveSet = vi.fn();
const logOut = vi.fn();
const clearDeviceData = vi.fn(async (opts: unknown) => void opts);
let stored: QueuedSet[] = [];
vi.mock("@/app/(app)/workout/actions", () => ({ saveSet: (i: unknown) => saveSet(i) }));
vi.mock("@/app/(auth)/actions", () => ({ logOut: () => logOut() }));
vi.mock("./deviceData", () => ({ clearDeviceData: (o: unknown) => clearDeviceData(o) }));
vi.mock("@/lib/offline/store", () => ({
  loadQueue: async () => stored,
  saveQueue: async (q: QueuedSet[]) => {
    stored = q;
  },
}));

import { LogoutButton } from "./LogoutButton";

const queued = (setNumber: number): QueuedSet => ({
  key: `w|bench|${setNumber}`,
  queuedAt: 1,
  attempts: 0,
  input: { workoutId: "w", exerciseSlug: "bench", position: 1, setNumber, weightKg: 60, reps: 8, rpe: null, setType: "normal" },
});

beforeEach(() => {
  stored = [];
  saveSet.mockReset();
  logOut.mockReset();
  clearDeviceData.mockClear();
});
afterEach(cleanup);

describe("LogoutButton", () => {
  it("uploads waiting sets, then logs out without asking", async () => {
    stored = [queued(1), queued(2)];
    saveSet.mockResolvedValue({ ok: true, id: "s" });
    render(<LogoutButton />);
    fireEvent.click(screen.getByRole("button", { name: /log out/i }));
    await waitFor(() => expect(logOut).toHaveBeenCalled());
    expect(saveSet).toHaveBeenCalledTimes(2);
    expect(clearDeviceData).toHaveBeenCalledWith({ tellServer: true });
  });

  it("warns about sets that still can't upload and keeps them", async () => {
    stored = [queued(1), queued(2)];
    saveSet.mockRejectedValue(new Error("offline"));
    render(<LogoutButton />);
    fireEvent.click(screen.getByRole("button", { name: /log out/i }));
    expect(await screen.findByText(/2 sets haven't uploaded yet/)).toBeTruthy();
    expect(logOut).not.toHaveBeenCalled();
    expect(stored).toHaveLength(2);
  });
});
