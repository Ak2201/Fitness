import { describe, expect, it } from "vitest";
import { CODE_ALPHABET, decryptPayload, encryptPayload, generatePairingCode, hashPairingCode, normalizePairingCode, PAIRING_MINUTES } from "./pairing";

describe("pairing codes", () => {
  it("are 8 characters from an alphabet without look-alikes, shown as XXXX-XXXX", () => {
    for (let i = 0; i < 200; i++) {
      const code = generatePairingCode();
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      for (const ch of code.replace("-", "")) expect(CODE_ALPHABET).toContain(ch);
    }
    expect(CODE_ALPHABET).not.toMatch(/[01IOL]/);
  });

  it("accept what people type: lower case, spaces, missing or extra dashes", () => {
    expect(normalizePairingCode("k7p2 9qxm")).toBe("K7P2-9QXM");
    expect(normalizePairingCode(" K7P29QXM ")).toBe("K7P2-9QXM");
    expect(normalizePairingCode("k7p2--9qxm")).toBe("K7P2-9QXM");
  });

  it("reject wrong lengths and characters that are never in a code (0, O, 1, I, L)", () => {
    expect(normalizePairingCode("ABC0-DEFG")).toBeNull();
    expect(normalizePairingCode("ABCD-EFGI")).toBeNull();
    expect(normalizePairingCode("ABCD-EFG")).toBeNull();
    expect(normalizePairingCode("ABCD-EFGHJ")).toBeNull();
    expect(normalizePairingCode("")).toBeNull();
  });

  it("hash the normalised code, so the same code typed differently finds the same row", () => {
    expect(hashPairingCode("K7P2-9QXM")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashPairingCode("k7p2 9qxm")).toBe(hashPairingCode("K7P2-9QXM"));
  });

  it("last 10 minutes", () => {
    expect(PAIRING_MINUTES).toBe(10);
  });
});

describe("payload encryption", () => {
  const token = "v1.refresh-token-abc123_XYZ";

  it("round-trips with the right code and fails with any other", async () => {
    const payload = await encryptPayload(token, "K7P2-9QXM");
    expect(payload).not.toContain(token);
    expect(payload.length).toBeGreaterThanOrEqual(40);
    expect(await decryptPayload(payload, "k7p2 9qxm")).toBe(token);
    expect(await decryptPayload(payload, "K7P2-9QXN")).toBeNull();
  });

  it("is different every time (random salt and IV) and rejects tampering", async () => {
    const a = await encryptPayload(token, "K7P2-9QXM");
    const b = await encryptPayload(token, "K7P2-9QXM");
    expect(a).not.toBe(b);
    const parts = a.split(".");
    parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA");
    expect(await decryptPayload(parts.join("."), "K7P2-9QXM")).toBeNull();
    expect(await decryptPayload("garbage", "K7P2-9QXM")).toBeNull();
  });
});
