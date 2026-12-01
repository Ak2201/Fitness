/**
 * Server logs must never contain health data, food, names, emails or request bodies. Log a fixed
 * scope/step and, at most, an error's code, HTTP status or class name, via safeErrorInfo().
 * tests/privacy/logging.test.ts fails the build if a console call logs anything else.
 */
export function safeErrorInfo(e: unknown): string {
  if (e && typeof e === "object") {
    const o = e as { code?: unknown; status?: unknown; statusCode?: unknown; name?: unknown };
    if (typeof o.code === "string" && /^[A-Za-z0-9_]{1,20}$/.test(o.code)) return o.code;
    const status = typeof o.status === "number" ? o.status : typeof o.statusCode === "number" ? o.statusCode : null;
    if (status !== null) return `status ${status}`;
    if (typeof o.name === "string" && /^[A-Za-z]{1,40}$/.test(o.name)) return o.name;
  }
  return "unknown";
}

export function logFailure(scope: string, step: string, e?: unknown): void {
  console.error(`[${scope}] ${step} failed`, safeErrorInfo(e));
}
