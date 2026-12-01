"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { generateToken } from "@/lib/shortcuts/tokens";

const MAX_TOKENS = 10;
export type CreateResult = { ok: true; token: string } | { ok: false; error: string };
export type ActionResult = { ok: true } | { ok: false; error: string };

const createSchema = z.object({
  name: z.string().trim().min(1, "Give it a name").max(40, "Keep it under 40 characters"),
  timezone: z
    .string()
    .max(64)
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    })
    .nullable(),
});

/** Makes a new key. The key is returned once and only its hash is stored. */
export async function createAccessToken(input: unknown): Promise<CreateResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the name." };
  const { supabase, userId } = await requireUser();
  const { count } = await supabase.from("access_tokens").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= MAX_TOKENS) return { ok: false, error: `You can have up to ${MAX_TOKENS} keys. Revoke one you no longer use.` };
  const t = generateToken();
  const { error } = await supabase
    .from("access_tokens")
    .insert({ user_id: userId, name: parsed.data.name, token_hash: t.hash, prefix: t.prefix, timezone: parsed.data.timezone });
  if (error) {
    console.error("[shortcuts] create token failed", error.code);
    return { ok: false, error: "Couldn't make a key. Please try again." };
  }
  return { ok: true, token: t.token };
}

export async function revokeAccessToken(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ id: z.uuid() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Unknown key." };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("access_tokens").delete().eq("id", parsed.data.id);
  if (error) {
    console.error("[shortcuts] revoke failed", error.code);
    return { ok: false, error: "Couldn't revoke it. Please try again." };
  }
  return { ok: true };
}
