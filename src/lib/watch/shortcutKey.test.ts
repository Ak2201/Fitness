import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { generateShortcutKey, hashShortcutKey, openTokens, sealTokens, secretFrom, shortcutKeyFromHeader } from "./shortcutKey";

describe("watch Shortcut keys", () => {
  it("are fw_ + 43 url-safe characters, and only the hash is meant to be stored", () => {
    const { key, hash } = generateShortcutKey();
    expect(key).toMatch(/^fw_[A-Za-z0-9_-]{43}$/);
    expect(hash).toBe(hashShortcutKey(key));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(shortcutKeyFromHeader(`Bearer ${key}`)).toBe(key);
    expect(shortcutKeyFromHeader("Bearer fp_" + "x".repeat(43))).toBeNull(); // an iPhone Shortcut key isn't a watch key
    expect(shortcutKeyFromHeader(null)).toBeNull();
  });

  it("the secret must be exactly 32 bytes", () => {
    expect(secretFrom(randomBytes(32).toString("base64"))).toHaveLength(32);
    expect(secretFrom(randomBytes(16).toString("base64"))).toBeNull();
    expect(secretFrom(undefined)).toBeNull();
  });

  it("sealed tokens open only with the same secret and reject tampering", () => {
    const secret = randomBytes(32);
    const tokens = { accessToken: "a.b.c", refreshToken: "r-123", expiresAt: 1_900_000_000 };
    const blob = sealTokens(tokens, secret);
    expect(blob).not.toContain("r-123");
    expect(openTokens(blob, secret)).toEqual(tokens);
    expect(openTokens(blob, randomBytes(32))).toBeNull();
    const parts = blob.split(".");
    parts[2] = parts[2].slice(0, -2) + (parts[2].endsWith("AA") ? "BB" : "AA");
    expect(openTokens(parts.join("."), secret)).toBeNull();
    expect(openTokens("nope", secret)).toBeNull();
  });
});
