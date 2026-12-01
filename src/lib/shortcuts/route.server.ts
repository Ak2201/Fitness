import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { supabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";
import { hashToken, localToday, tokenFromHeader } from "./tokens";

const MAX_BODY = 10_000;
export type ShortcutContext = {
  db: SupabaseClient<Database>;
  tokenHash: string;
  today: () => Promise<string>;
  /** The time zone saved with the token (from the phone that created it), if any. */
  timeZone: () => Promise<string | undefined>;
};

/** A short sentence the Shortcut can show ("Show Result"); never logged on the server. */
export const reply = (status: number, message: string) => NextResponse.json({ ok: status < 300, message }, { status });

/** Maps database errors to what the person holding the phone should see. */
export function fromDbError(error: { code?: string } | null): NextResponse | null {
  if (!error) return null;
  switch (error.code) {
    case "28000":
      return reply(401, "This shortcut's key isn't valid any more. Make a new one under More → Shortcuts.");
    case "53400":
      return reply(429, "Too many requests from this shortcut. Try again in an hour.");
    case "22008":
      return reply(400, "That date is out of range.");
    case "23514":
      return reply(400, "One of the values is out of range.");
    default:
      console.error("[shortcuts] database error", error.code ?? "unknown");
      return reply(500, "Couldn't save that. Please try again.");
  }
}

/**
 * Authenticates a Shortcut request by its Bearer token, validates the JSON body with `schema`,
 * and hands the handler a database client that can only call the token-scoped functions.
 */
export async function handleShortcut<S extends z.ZodType>(
  request: Request,
  schema: S,
  handler: (input: z.infer<S>, ctx: ShortcutContext) => Promise<NextResponse>,
): Promise<NextResponse> {
  const token = tokenFromHeader(request.headers.get("authorization"));
  if (!token) return reply(401, "Missing key. Add the Authorization header from More → Shortcuts.");

  const text = await request.text();
  if (text.length > MAX_BODY) return reply(413, "That request is too large.");
  let body: unknown;
  try {
    body = text.trim() ? JSON.parse(text) : {};
  } catch {
    return reply(400, "The shortcut didn't send JSON. Set Request Body to JSON.");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return reply(400, parsed.error.issues[0]?.message ?? "Some values didn't look right.");

  const { url, key } = supabaseEnv();
  const db = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const tokenHash = hashToken(token);
  let context: Promise<string | null> | undefined;
  const zone = () =>
    (context ??= (async () => {
      const { data, error } = await db.rpc("shortcut_context", { p_token_hash: tokenHash });
      if (error) throw error;
      return (data as { timezone?: string | null } | null)?.timezone ?? null;
    })());
  const today = async () => localToday(await zone());
  const timeZone = async () => (await zone()) ?? undefined;
  try {
    return await handler(parsed.data, { db, tokenHash, today, timeZone });
  } catch (e) {
    return fromDbError(e as { code?: string }) ?? reply(500, "Something went wrong.");
  }
}
