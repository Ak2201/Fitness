import "server-only";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { logFailure } from "@/lib/log";
import { hashToken, tokenFromHeader } from "@/lib/shortcuts/tokens";
import { supabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";
import { API_KINDS, type ApiPath, apiErrorFor, parseRange, shapeReadResponse } from "./read";

/** Personal data: never cached by browsers or proxies. No CORS headers, so web pages on other sites can't read it. */
const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const fail = (status: number, message: string) => NextResponse.json({ error: message }, { status, headers: HEADERS });

/**
 * GET /api/v1/<kind>?from=YYYY-MM-DD&to=YYYY-MM-DD with `Authorization: Bearer fp_…`.
 * Only the token's hash goes to the database; `api_read` (anon, SECURITY DEFINER) checks the key, its read
 * permission and the shared 120-an-hour limit. "Today" for the default range is UTC, so no extra lookup counts
 * against the limit.
 */
export async function handleApiRead(request: Request, path: ApiPath, now: Date = new Date()): Promise<NextResponse> {
  const token = tokenFromHeader(request.headers.get("authorization"));
  if (!token) return fail(401, "Missing or malformed key. Send Authorization: Bearer followed by your key.");

  const params = new URL(request.url).searchParams;
  const range = parseRange({ from: params.get("from"), to: params.get("to") }, now.toISOString().slice(0, 10));
  if (!range.ok) return fail(400, range.error);

  const kind = API_KINDS[path];
  try {
    const { url, key } = supabaseEnv();
    const db = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.rpc("api_read", { p_token_hash: hashToken(token), p_kind: kind, p_from: range.from, p_to: range.to });
    if (error) {
      const mapped = apiErrorFor(error);
      if (mapped.status === 500) logFailure("api", "read", error);
      return fail(mapped.status, mapped.message);
    }
    const shaped = shapeReadResponse(kind, range, data);
    if (!shaped.ok) {
      logFailure("api", "shape response");
      return fail(500, apiErrorFor(null).message);
    }
    return NextResponse.json(shaped.body, { status: 200, headers: HEADERS });
  } catch (e) {
    logFailure("api", "read", e);
    return fail(500, apiErrorFor(null).message);
  }
}
