/**
 * In local development (supabase start), confirmation emails go to Mailpit, not a real inbox.
 * Returns its address so the auth screens can point there; null in production or with a hosted project.
 */
export function devInboxUrl(env: Record<string, string | undefined> = process.env): string | null {
  if (env.NODE_ENV !== "development") return null;
  const url = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const local = /^http:\/\/(127\.0\.0\.1|localhost):54321\/?$/.test(url);
  return local ? "http://127.0.0.1:54324" : null;
}
