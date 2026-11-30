/** Throws a RangeError (without echoing the value) when n is not a finite number within bounds. */
export function assertFinite(name: string, n: number, min = -Infinity, max = Infinity): void {
  if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max) {
    throw new RangeError(`${name} is out of range`);
  }
}
