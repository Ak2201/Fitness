/**
 * Barcodes from the camera: only accept product codes whose check digit is right, so a misread
 * can't look up the wrong food. UPC-E (the short code on small packs) is expanded to UPC-A.
 */
export const PRODUCT_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"] as const;

export function isValidGtin(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  // From the right (excluding the check digit), weights alternate 3, 1, 3, 1…
  const sum = digits.reverse().reduce((t, d, i) => t + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [s, d1, d2, d3, d4, d5, d6, c] = code.split("");
  let body: string;
  if (d6 === "0" || d6 === "1" || d6 === "2") body = `${d1}${d2}${d6}0000${d3}${d4}${d5}`;
  else if (d6 === "3") body = `${d1}${d2}${d3}00000${d4}${d5}`;
  else if (d6 === "4") body = `${d1}${d2}${d3}${d4}00000${d5}`;
  else body = `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  const upcA = `${s}${body}${c}`;
  return isValidGtin(upcA) ? upcA : null;
}

export function normalizeScan({ rawValue, format }: { rawValue: string; format: string }): string | null {
  const code = rawValue.trim();
  if (format === "upc_e") return expandUpcE(code);
  if (!(PRODUCT_FORMATS as readonly string[]).includes(format)) return null;
  return isValidGtin(code) ? code : null;
}
