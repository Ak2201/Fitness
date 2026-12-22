// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildShareCard } from "@/lib/workouts/shareCard";
import { ShareWorkout } from "./ShareWorkout";

const card = buildShareCard(
  {
    name: "Push day",
    performedOn: "2026-12-22",
    durationSeconds: 3600,
    volumeKg: 5000,
    setsDone: 12,
    records: 1,
    exercises: [{ name: "Bench press", trackingType: "weight_reps", sets: [{ weightKg: 100, reps: 5, durationSeconds: null, distanceM: null, setType: "normal" }] }],
  },
  { weight: "kg", distance: "km" },
);

const fillText = vi.fn();
const fakeCtx = {
  font: "",
  fillStyle: "",
  textAlign: "left",
  textBaseline: "top",
  measureText: (t: string) => ({ width: t.length * 10 }),
  fillText,
  fillRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  arcTo: vi.fn(),
  closePath: vi.fn(),
  fill: vi.fn(),
};

beforeEach(() => {
  fillText.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => fakeCtx) as never);
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
    cb(new Blob(["png"], { type: "image/png" }));
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "share");
  Reflect.deleteProperty(navigator, "canShare");
});

const openSheet = async () => {
  render(<ShareWorkout card={card} />);
  fireEvent.click(screen.getByRole("button", { name: "Share" }));
  return within(await screen.findByRole("dialog", { name: "Share workout" }));
};

describe("ShareWorkout", () => {
  it("previews the card and offers a download when the browser can't share files", async () => {
    const sheet = await openSheet();
    expect(sheet.getByRole("img", { name: /^Workout card: Push day/ })).toBeTruthy();
    expect(sheet.getByRole("radio", { name: "Light" }).getAttribute("aria-checked")).toBe("true");
    const download = sheet.getByRole("button", { name: "Download image" });
    await waitFor(() => expect((download as HTMLButtonElement).disabled).toBe(false));
    expect(sheet.queryByRole("button", { name: "Share image" })).toBeNull();
    expect(fillText.mock.calls.map((c) => c[0])).toEqual(expect.arrayContaining(["FitPlan", "Push day", "Bench press", "100 kg × 5"]));

    const createObjectURL = vi.fn(() => "blob:x");
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(download);
    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    expect(sheet.getByText("Image saved.")).toBeTruthy();
  });

  it("shares the PNG through the system share sheet, and ignores a cancel", async () => {
    const share = vi.fn().mockRejectedValueOnce(Object.assign(new Error("cancel"), { name: "AbortError" })).mockResolvedValue(undefined);
    Object.assign(navigator, { share, canShare: () => true });
    const sheet = await openSheet();
    const btn = await sheet.findByRole("button", { name: "Share image" });
    await waitFor(() => expect((btn as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(btn);
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const arg = share.mock.calls[0][0] as { files: File[] };
    expect(arg.files[0].name).toBe("fitplan-push-day-2026-12-22.png");
    expect(arg.files[0].type).toBe("image/png");
    expect(sheet.queryByText(/Couldn't open sharing/)).toBeNull();
  });

  it("redraws in the dark style", async () => {
    const sheet = await openSheet();
    await waitFor(() => expect(fillText).toHaveBeenCalled());
    fillText.mockClear();
    fireEvent.click(sheet.getByRole("radio", { name: "Dark" }));
    await waitFor(() => expect(fillText).toHaveBeenCalled());
    expect(sheet.getByRole("radio", { name: "Dark" }).getAttribute("aria-checked")).toBe("true");
  });

  it("explains when the browser can't draw the image", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => null) as never);
    const sheet = await openSheet();
    expect(await sheet.findByText("This browser can't make the image.")).toBeTruthy();
  });
});
