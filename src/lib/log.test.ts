import { describe, expect, it, vi } from "vitest";
import { logFailure, safeErrorInfo } from "./log";

describe("safeErrorInfo", () => {
  it("keeps only a code, a status or a class name", () => {
    expect(safeErrorInfo({ code: "23505", message: 'Key (name)=(My breakfast) already exists' })).toBe("23505");
    expect(safeErrorInfo({ status: 429, message: "x" })).toBe("status 429");
    expect(safeErrorInfo({ statusCode: 410 })).toBe("status 410");
    expect(safeErrorInfo(new TypeError("weight 80.4 for user@example.com"))).toBe("TypeError");
  });
  it("anything else is just 'unknown'", () => {
    expect(safeErrorInfo("80.4 kg")).toBe("unknown");
    expect(safeErrorInfo({ code: "has spaces and 80 kg" })).toBe("unknown");
    expect(safeErrorInfo(null)).toBe("unknown");
  });
  it("logFailure never prints the message", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logFailure("food", "logFood", new Error("Dal, 348 kcal"));
    expect(spy).toHaveBeenCalledWith("[food] logFood failed", "Error");
    expect(JSON.stringify(spy.mock.calls)).not.toMatch(/Dal|348/);
    spy.mockRestore();
  });
});
