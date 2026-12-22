// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const saveProfile = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ saveProfile: (...a: unknown[]) => saveProfile(...a) }));

import { ProfileForm } from "./ProfileForm";

const initial = { displayName: "Sam", dateOfBirth: "1990-05-01", sex: "male" as const, heightCm: 178 };

beforeEach(() => saveProfile.mockReset().mockResolvedValue({ ok: true, under18: false, bodyChanged: false }));
afterEach(cleanup);

describe("ProfileForm", () => {
  it("flags an under-18 date of birth without blocking the save", async () => {
    render(<ProfileForm initial={initial} today="2026-12-22" preferFeet={false} />);
    expect(screen.queryByText(/under 18/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "2010-03-01" } });
    expect(screen.getByText(/under 18/).textContent).toContain("This is not medical advice.");
    expect(screen.getByRole("link", { name: "Update my plan" }).getAttribute("href")).toBe("/onboarding");
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(saveProfile.mock.calls[0][0]).toMatchObject({ dateOfBirth: "2010-03-01" });
  });

  it("in feet and inches, an untouched height is sent as the stored cm (no rounding drift)", async () => {
    render(<ProfileForm initial={initial} today="2026-12-22" preferFeet />);
    expect((screen.getByLabelText("Feet") as HTMLInputElement).value).toBe("5");
    expect((screen.getByLabelText("Inches") as HTMLInputElement).value).toBe("10");
    expect(screen.queryByRole("note")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await screen.findByRole("status");
    expect(saveProfile.mock.calls[0][0]).toMatchObject({ height: { unit: "cm", cm: 178 } });
  });

  it("sends typed feet and inches for the server to convert, and shows the recalculate note", async () => {
    render(<ProfileForm initial={initial} today="2026-12-22" preferFeet />);
    fireEvent.change(screen.getByLabelText("Inches"), { target: { value: "11" } });
    expect(screen.getByRole("note").textContent).toContain("Your targets use these.");
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    await screen.findByRole("status");
    expect(saveProfile.mock.calls[0][0]).toMatchObject({ height: { unit: "ftin", feet: 5, inches: 11 } });
  });

  it("shows field errors from the server", async () => {
    saveProfile.mockResolvedValue({ ok: false, error: "Some details need another look.", fieldErrors: { height: "Height must be between 100 and 250 cm" } });
    render(<ProfileForm initial={initial} today="2026-12-22" preferFeet={false} />);
    fireEvent.change(screen.getByLabelText("Height in centimetres"), { target: { value: "300" } });
    fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
    expect(await screen.findByText("Height must be between 100 and 250 cm")).toBeTruthy();
    expect(screen.getByLabelText("Height in centimetres").getAttribute("aria-invalid")).toBe("true");
  });
});
