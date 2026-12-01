import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * For protected Server Components / Actions. Verifies the JWT (getClaims) and redirects to
 * /login when there is no valid session. The proxy also guards these routes; this is defense in depth.
 */
export async function requireUser() {
  // Session checks compare token expiry with the clock, so mark this as request-time first.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  return { supabase, userId, email: (data.claims.email as string | undefined) ?? null };
}

/** For route handlers: the verified user, or null (respond 401 instead of redirecting). */
export async function getApiUser() {
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? { supabase, userId } : null;
}
