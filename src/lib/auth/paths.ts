const PROTECTED_PREFIXES = ["/dashboard", "/onboarding", "/plan", "/food", "/workout", "/progress", "/more", "/activity", "/coach"];
const AUTH_PAGES = ["/login", "/signup"];

const matches = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => matches(pathname, p));
}

export function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.some((p) => matches(pathname, p));
}

/**
 * Only allow same-site relative redirects (prevents open redirects via ?next=).
 * Falls back to `fallback` for anything else.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\r\n\t]/.test(next)) return fallback;
  return next;
}
