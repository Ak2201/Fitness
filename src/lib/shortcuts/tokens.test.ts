import { describe, expect, it } from "vitest";
import { generateToken, hashToken, localToday, tokenFromHeader } from "./tokens";

describe("generateToken", () => {
  it("makes a long random token, its SHA-256 hash and a short display prefix", () => {
    const t = generateToken();
    expect(t.token).toMatch(/^fp_[A-Za-z0-9_-]{43}$/);
    expect(t.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(t.hash).toBe(hashToken(t.token));
    expect(t.prefix).toBe(t.token.slice(3, 9));
    expect(generateToken().token).not.toBe(t.token);
  });
});

describe("tokenFromHeader", () => {
  const t = generateToken().token;
  it("reads a Bearer token and rejects anything else", () => {
    expect(tokenFromHeader(`Bearer ${t}`)).toBe(t);
    expect(tokenFromHeader(`bearer ${t}`)).toBe(t);
    expect(tokenFromHeader(t)).toBe(null);
    expect(tokenFromHeader("Bearer fp_short")).toBe(null);
    expect(tokenFromHeader(null)).toBe(null);
  });
});

describe("localToday", () => {
  it("uses the time zone when known, otherwise UTC", () => {
    const now = new Date("2026-12-01T20:00:00Z");
    expect(localToday("Asia/Kolkata", now)).toBe("2026-12-02"); // 01:30 next day
    expect(localToday("America/New_York", now)).toBe("2026-12-01");
    expect(localToday(null, now)).toBe("2026-12-01");
    expect(localToday("Not/AZone", now)).toBe("2026-12-01");
  });
});
