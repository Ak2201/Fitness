import { describe, expect, it } from "vitest";
import { expandUpcE, isValidGtin, normalizeScan } from "./barcode";

describe("isValidGtin (mod-10 check digit)", () => {
  it("accepts real EAN-13, EAN-8, UPC-A and GTIN-14 codes", () => {
    expect(isValidGtin("8901058000290")).toBe(true); // EAN-13
    expect(isValidGtin("4006381333931")).toBe(true); // EAN-13
    expect(isValidGtin("96385074")).toBe(true); // EAN-8
    expect(isValidGtin("036000291452")).toBe(true); // UPC-A
    expect(isValidGtin("10012345678902")).toBe(true); // GTIN-14
  });
  it("rejects a misread digit, wrong lengths and non-digits", () => {
    expect(isValidGtin("8901058000291")).toBe(false);
    expect(isValidGtin("036000291453")).toBe(false);
    expect(isValidGtin("12345")).toBe(false);
    expect(isValidGtin("89010580002a0")).toBe(false);
    expect(isValidGtin("")).toBe(false);
  });
});

describe("expandUpcE", () => {
  it("expands the short UPC-E form to UPC-A", () => {
    expect(expandUpcE("04252614")).toBe("042100005264");
    expect(expandUpcE("01234505")).toBe("012000003455"); // last digit 0 → manufacturer 120, product 345
    expect(expandUpcE("12345678")).toBe(null); // number system must be 0 or 1… and check must match
  });
});

describe("normalizeScan", () => {
  it("returns the digits to look up, or null for misreads", () => {
    expect(normalizeScan({ rawValue: "8901058000290", format: "ean_13" })).toBe("8901058000290");
    expect(normalizeScan({ rawValue: " 8901058000290\n", format: "ean_13" })).toBe("8901058000290");
    expect(normalizeScan({ rawValue: "8901058000291", format: "ean_13" })).toBe(null);
    expect(normalizeScan({ rawValue: "04252614", format: "upc_e" })).toBe("042100005264");
    expect(normalizeScan({ rawValue: "https://example.com", format: "qr_code" })).toBe(null);
  });
});
