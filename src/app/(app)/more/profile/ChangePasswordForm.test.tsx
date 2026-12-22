// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const verifyCurrentPassword = vi.fn();
const updateUser = vi.fn();
const forgetWatches = vi.fn();
vi.mock("./actions", () => ({ forgetWatchesAfterPasswordChange: () => forgetWatches() }));
vi.mock("./verifyPassword", () => ({ verifyCurrentPassword: (...a: unknown[]) => verifyCurrentPassword(...a) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { updateUser: (...a: unknown[]) => updateUser(...a) } }) }));

import { ChangePasswordForm } from "./ChangePasswordForm";

beforeEach(() => {
  verifyCurrentPassword.mockReset().mockResolvedValue("ok");
  updateUser.mockReset().mockResolvedValue({ data: {}, error: null });
  forgetWatches.mockReset().mockResolvedValue({ removed: 0 });
});
afterEach(cleanup);

function fill(current: string, next: string, confirm: string) {
  fireEvent.change(screen.getByLabelText("Current password"), { target: { value: current } });
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: next } });
  fireEvent.change(screen.getByLabelText("Type the new password again"), { target: { value: confirm } });
  fireEvent.click(screen.getByRole("button", { name: "Change password" }));
}

describe("ChangePasswordForm", () => {
  it("checks the current password first, then saves the new one", async () => {
    render(<ChangePasswordForm email="me@example.test" />);
    fill("old-secret", "new-secret-1", "new-secret-1");
    expect((await screen.findByRole("status")).textContent).toBe("Password changed.");
    expect(verifyCurrentPassword).toHaveBeenCalledWith("me@example.test", "old-secret");
    expect(updateUser).toHaveBeenCalledWith({ password: "new-secret-1" });
    expect(verifyCurrentPassword.mock.invocationCallOrder[0]).toBeLessThan(updateUser.mock.invocationCallOrder[0]);
    expect((screen.getByLabelText("Current password") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("New password") as HTMLInputElement).value).toBe("");
  });

  it("after the change, signed-out watches and Shortcut keys are forgotten and the message says to set them up again", async () => {
    forgetWatches.mockResolvedValue({ removed: 2 });
    render(<ChangePasswordForm email="me@example.test" />);
    fill("old-secret", "new-secret-1", "new-secret-1");
    expect((await screen.findByRole("status")).textContent).toMatch(/Apple Watch and Watch Shortcuts were signed out/);
    expect(forgetWatches).toHaveBeenCalledTimes(1);
    expect(updateUser.mock.invocationCallOrder[0]).toBeLessThan(forgetWatches.mock.invocationCallOrder[0]);
  });

  it("a wrong current password shows an error and changes nothing", async () => {
    verifyCurrentPassword.mockResolvedValue("wrong");
    render(<ChangePasswordForm email="me@example.test" />);
    fill("wrong-one", "new-secret-1", "new-secret-1");
    expect((await screen.findByRole("alert")).textContent).toBe("That isn't your current password.");
    expect(updateUser).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Current password").getAttribute("aria-invalid")).toBe("true");
  });

  it("a failed check (offline, rate limit) isn't shown as a wrong password", async () => {
    verifyCurrentPassword.mockResolvedValue("error");
    render(<ChangePasswordForm email="me@example.test" />);
    fill("old-secret", "new-secret-1", "new-secret-1");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Couldn't check your password/);
    expect(updateUser).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Current password").getAttribute("aria-invalid")).toBeNull();
  });

  it("blocks new passwords that don't match, before checking anything", async () => {
    render(<ChangePasswordForm email="me@example.test" />);
    fill("old-secret", "new-secret-1", "new-secret-2");
    expect((await screen.findByRole("alert")).textContent).toBe("The new passwords don't match");
    expect(verifyCurrentPassword).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("blocks a new password shorter than 8 characters", async () => {
    render(<ChangePasswordForm email="me@example.test" />);
    fill("old-secret", "short", "short");
    expect((await screen.findByRole("alert")).textContent).toMatch(/at least 8/);
    expect(verifyCurrentPassword).not.toHaveBeenCalled();
  });

  it("explains Supabase's errors in plain words", async () => {
    updateUser.mockResolvedValue({ data: {}, error: { code: "weak_password", message: "raw" } });
    render(<ChangePasswordForm email="me@example.test" />);
    fill("old-secret", "new-secret-1", "new-secret-1");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/too easy to guess/));
  });

  it("without an email it asks to log in again instead of trying", async () => {
    render(<ChangePasswordForm email={null} />);
    fill("old-secret", "new-secret-1", "new-secret-1");
    expect((await screen.findByRole("alert")).textContent).toMatch(/Log out and back in/);
    expect(verifyCurrentPassword).not.toHaveBeenCalled();
  });
});
