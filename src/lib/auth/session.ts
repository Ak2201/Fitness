import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * For protected Server Components / Actions. Verifies the JWT (getClaims) and redirects to
 * /login when there is no valid session. The proxy also guards these routes; this is defense in depth.
 */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  return { supabase, userId, email: (data.claims.email as string | undefined) ?? null };
}

/** For route handlers: the verified user, or null (respond 401 instead of redirecting). */
export async function getApiUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? { supabase, userId } : null;
}
