import { beforeEach, describe, expect, it, vi } from "vitest";

/** finishWorkout's Strava hook: queued with `after`, with the zone read up front, and never throws. */
const queued: (() => unknown)[] = [];
let afterThrows = false;
vi.mock("next/server", () => ({
  after: (fn: () => unknown) => {
    if (afterThrows) throw new Error("outside a request");
    queued.push(fn);
  },
}));
vi.mock("@/lib/time/server", () => ({ getUserTimeZone: async () => "Asia/Kolkata" }));
const auto = vi.fn(async () => {});
vi.mock("./service.server", () => ({ autoUploadToStrava: (...args: unknown[]) => auto(...(args as [])) }));
const { scheduleStravaAutoUpload } = await import("./after.server");

beforeEach(() => {
  queued.length = 0;
  afterThrows = false;
  auto.mockClear();
});

describe("scheduleStravaAutoUpload", () => {
  it("runs the auto-upload after the response, as the user, with their time zone", async () => {
    await scheduleStravaAutoUpload("client" as never, "user-1", "workout-1");
    expect(auto).not.toHaveBeenCalled();
    expect(queued).toHaveLength(1);
    await queued[0]();
    expect(auto).toHaveBeenCalledWith("client", "user-1", "workout-1", "Asia/Kolkata");
  });

  it("uses a zone passed by the caller (the watch's x-time-zone header, no cookie there)", async () => {
    await scheduleStravaAutoUpload("client" as never, "user-1", "workout-1", "Europe/London");
    await queued[0]();
    expect(auto).toHaveBeenCalledWith("client", "user-1", "workout-1", "Europe/London");
  });

  it("falls back to the cookie zone when the passed zone is missing or invalid", async () => {
    await scheduleStravaAutoUpload("client" as never, "user-1", "workout-1", "Not/AZone");
    await queued[0]();
    expect(auto).toHaveBeenCalledWith("client", "user-1", "workout-1", "Asia/Kolkata");
  });

  it("never throws, so finishing a workout can't fail because of Strava", async () => {
    afterThrows = true;
    await expect(scheduleStravaAutoUpload("client" as never, "user-1", "workout-1")).resolves.toBeUndefined();
  });
});
