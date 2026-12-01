import { describe, expect, it } from "vitest";
import { buildCsp, securityHeaders } from "./headers";

const hosted = "https://abcdefghijklmnop.supabase.co";
const directive = (csp: string, name: string) => csp.split(";").map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? "";

describe("buildCsp", () => {
  it("allows only our own origin and the Supabase project", () => {
    const csp = buildCsp({ supabaseUrl: hosted, dev: false });
    expect(directive(csp, "default-src")).toBe("default-src 'self'");
    expect(directive(csp, "connect-src")).toBe(`connect-src 'self' ${hosted} wss://abcdefghijklmnop.supabase.co`);
    expect(directive(csp, "img-src")).toContain(hosted);
    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(directive(csp, "worker-src")).toBe("worker-src 'self' blob:");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("allows WebAssembly for the barcode scanner, nothing else extra", () => {
    expect(directive(buildCsp({ supabaseUrl: hosted, dev: false }), "script-src")).toBe("script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'");
  });

  it("production never allows eval; dev does (React dev tools need it)", () => {
    expect(directive(buildCsp({ supabaseUrl: hosted, dev: false }), "script-src")).not.toContain("'unsafe-eval'");
    expect(directive(buildCsp({ supabaseUrl: hosted, dev: true }), "script-src")).toContain("'unsafe-eval'");
  });

  it("a local http Supabase gets ws:// and no forced https upgrade", () => {
    const csp = buildCsp({ supabaseUrl: "http://127.0.0.1:54321", dev: true });
    expect(directive(csp, "connect-src")).toContain("ws://127.0.0.1:54321");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("works without a Supabase URL (build machines)", () => {
    expect(directive(buildCsp({ supabaseUrl: undefined, dev: false }), "connect-src")).toBe("connect-src 'self'");
    expect(directive(buildCsp({ supabaseUrl: "nonsense", dev: false }), "connect-src")).toBe("connect-src 'self'");
  });
});

describe("securityHeaders", () => {
  it("sets the standard hardening headers", () => {
    const h = Object.fromEntries(securityHeaders({ supabaseUrl: hosted, dev: false }).map((x) => [x.key, x.value]));
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Strict-Transport-Security"]).toMatch(/max-age=\d+/);
    expect(h["Permissions-Policy"]).toContain("camera=(self)");
    expect(h["Permissions-Policy"]).toContain("geolocation=()");
    expect(h["Content-Security-Policy"]).toBeTruthy();
  });
  it("no HSTS in dev (localhost is http)", () => {
    const keys = securityHeaders({ supabaseUrl: hosted, dev: true }).map((x) => x.key);
    expect(keys).not.toContain("Strict-Transport-Security");
  });
});
