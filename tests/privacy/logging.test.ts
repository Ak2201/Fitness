/**
 * Privacy guard: every console.* call in app code may only log fixed text plus an error code, status
 * or class name (or reminder counts). A call that logs a value, body, message or object fails here.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
  });
}

// Identifiers allowed in log arguments once string contents are removed.
const ALLOWED = [
  /\b[A-Za-z]+\??\.(?:error\??\.)?(?:code|status|name)\b/g, // error.code, rpc.error.code, e.status, removeError.name
  /\bresult\.(?:sent|gone|failed)\b/g, // reminder counts
  /\bAnthropic\.APIError\b/g,
  /\b[A-Za-z]+ instanceof\b/g, // a type check on the error, not its contents
  /\bsafeErrorInfo\(\s*[A-Za-z]+\s*\)/g,
  /\b(?:instanceof|Error|unknown|step|code|scope|w|message)\b/g, // fixed helpers' own parameters
];

describe("server logs never include data", () => {
  it("every console call logs only codes, statuses and fixed text", () => {
    const problems: string[] = [];
    for (const file of [...files("src")]) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        const m = line.match(/console\.(?:log|info|warn|error|debug)\((.*)\)/);
        if (!m) return;
        // Drop string literal contents but keep ${...} interpolations from template strings.
        let args = m[1]
          .replace(/"(?:[^"\\]|\\.)*"/g, '""')
          .replace(/'(?:[^'\\]|\\.)*'/g, "''")
          .replace(/`((?:[^`\\]|\\.)*)`/g, (_, body: string) => (body.match(/\$\{([^}]*)\}/g) ?? []).map((x) => x.slice(2, -1)).join(" "));
        for (const re of ALLOWED) args = args.replace(re, "");
        const leftovers = args.match(/[A-Za-z_$][\w$]*/g);
        if (leftovers?.length) problems.push(`${file}:${i + 1} logs ${leftovers.join(", ")}`);
      });
    }
    expect(problems).toEqual([]);
  });
});
