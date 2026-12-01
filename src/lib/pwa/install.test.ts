import { describe, expect, it } from "vitest";
import { installHint } from "./install";

const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const IPHONE_CHROME = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

describe("installHint", () => {
  it("iPhone Safari, not installed → Share-button instructions", () => {
    expect(installHint({ userAgent: IPHONE_SAFARI, standalone: false, touchPoints: 5, canPrompt: false })).toBe("ios-safari");
  });
  it("iPhone in another browser → open in Safari first", () => {
    expect(installHint({ userAgent: IPHONE_CHROME, standalone: false, touchPoints: 5, canPrompt: false })).toBe("ios-other");
  });
  it("iPad reporting a Mac user agent is still iOS (touch points give it away)", () => {
    expect(installHint({ userAgent: IPAD_DESKTOP_UA, standalone: false, touchPoints: 5, canPrompt: false })).toBe("ios-safari");
    expect(installHint({ userAgent: IPAD_DESKTOP_UA, standalone: false, touchPoints: 0, canPrompt: false })).toBe(null);
  });
  it("Android with the browser's install prompt available → install button", () => {
    expect(installHint({ userAgent: ANDROID, standalone: false, touchPoints: 5, canPrompt: true })).toBe("prompt");
    expect(installHint({ userAgent: ANDROID, standalone: false, touchPoints: 5, canPrompt: false })).toBe(null);
  });
  it("already installed → nothing", () => {
    expect(installHint({ userAgent: IPHONE_SAFARI, standalone: true, touchPoints: 5, canPrompt: false })).toBe(null);
    expect(installHint({ userAgent: ANDROID, standalone: true, touchPoints: 5, canPrompt: true })).toBe(null);
  });
});
