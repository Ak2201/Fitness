import { describe, expect, it } from "vitest";
import { base64UrlToBytes, toTimeInput } from "./vapid";

describe("base64UrlToBytes", () => {
  it("decodes base64url without padding", () => {
    expect([...base64UrlToBytes("AQID_-8")]).toEqual([1, 2, 3, 255, 239]);
    expect(base64UrlToBytes("BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM")).toHaveLength(65);
  });
});
describe("toTimeInput", () => {
  it("trims seconds and maps null to empty", () => {
    expect(toTimeInput("13:00:00")).toBe("13:00");
    expect(toTimeInput(null)).toBe("");
  });
});
