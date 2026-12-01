/**
 * HTTP security headers for every page. No nonces (they would force every page to render
 * dynamically), so scripts allow 'unsafe-inline' as the Next.js CSP guide describes for that setup.
 */
export interface HeaderOptions {
  supabaseUrl: string | undefined;
  dev: boolean;
}

function supabaseOrigins(url: string | undefined): { http: string; ws: string } | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return { http: u.origin, ws: `${u.protocol === "https:" ? "wss" : "ws"}://${u.host}` };
  } catch {
    return null;
  }
}

export function buildCsp({ supabaseUrl, dev }: HeaderOptions): string {
  const sb = supabaseOrigins(supabaseUrl);
  const secure = !dev && (sb === null || sb.http.startsWith("https:"));
  const directives = [
    "default-src 'self'",
    // wasm-unsafe-eval lets the barcode scanner compile its WebAssembly (served from /vendor).
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data:${sb ? ` ${sb.http}` : ""}`,
    "font-src 'self'",
    `connect-src 'self'${sb ? ` ${sb.http} ${sb.ws}` : ""}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (secure) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

export function securityHeaders(opts: HeaderOptions): { key: string; value: string }[] {
  const headers = [
    { key: "Content-Security-Policy", value: buildCsp(opts) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // camera: barcode scanning; screen-wake-lock: workout logger. Everything else off.
    { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), screen-wake-lock=(self)" },
  ];
  if (!opts.dev) headers.push({ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" });
  return headers;
}
