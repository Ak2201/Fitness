// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "fp_" + "k".repeat(43);
const createAccessToken = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ createAccessToken: (...a: unknown[]) => createAccessToken(...a), revokeAccessToken: vi.fn() }));

import { TokenManager } from "./TokenManager";

const row = (id: string, name: string, can_read: boolean) => ({ id, name, prefix: "abcdef", created_at: "2026-12-01T10:00:00Z", last_used_at: null, can_read });

beforeEach(() => createAccessToken.mockReset().mockResolvedValue({ ok: true, token: KEY }));
afterEach(cleanup);

describe("TokenManager", () => {
  it("makes write-only keys by default with one tap", async () => {
    render(<TokenManager tokens={[]} />);
    const box = screen.getByRole("checkbox", { name: /Can read my data/ });
    expect((box as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Make a key" }));
    await waitFor(() => expect(createAccessToken).toHaveBeenCalled());
    expect(createAccessToken.mock.calls[0][0]).toMatchObject({ name: "iPhone", canRead: false });
    expect((await screen.findByLabelText("New key", { exact: true })).textContent).toBe(KEY);
    expect(screen.queryByText(/can read your health data/)).toBeNull();
  });

  it("asks for read access only when switched on, warns, then switches it back off", async () => {
    render(<TokenManager tokens={[]} />);
    const box = screen.getByRole("checkbox", { name: /Can read my data/ }) as HTMLInputElement;
    fireEvent.click(box);
    fireEvent.click(screen.getByRole("button", { name: "Make a key" }));
    await waitFor(() => expect(createAccessToken.mock.calls[0][0]).toMatchObject({ canRead: true }));
    expect(await screen.findByText(/can read your health data/)).toBeTruthy();
    expect(box.checked).toBe(false);
  });

  it("shows which keys can read", () => {
    render(<TokenManager tokens={[row("1", "Laptop", true), row("2", "iPhone", false)]} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0].textContent).toContain("Can read");
    expect(items[1].textContent).toContain("Write only");
    expect(screen.getByRole("button", { name: "Revoke iPhone" })).toBeTruthy();
  });
});
