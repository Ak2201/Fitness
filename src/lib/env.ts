/**
 * Startup check of the server environment. Reports variable NAMES only, never values,
 * so the messages are safe to print in server logs.
 */
export interface EnvReport {
  errors: string[];
  warnings: string[];
}

type Env = Record<string, string | undefined>;
const present = (v: string | undefined) => typeof v === "string" && v.trim().length > 0;

/** `deployed` is true on the hosting platform (Vercel sets VERCEL_ENV), false on a developer machine. */
export function checkServerEnv(env: Env, deployed: boolean): EnvReport {
  const errors: string[] = [];
  const warnings: string[] = [];

  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!present(url)) {
    errors.push("NEXT_PUBLIC_SUPABASE_URL is missing.");
  } else {
    let parsed: URL | null = null;
    try {
      parsed = new URL(url!);
    } catch {
      errors.push("NEXT_PUBLIC_SUPABASE_URL is not a valid URL.");
    }
    if (parsed && deployed && parsed.protocol !== "https:") errors.push("NEXT_PUBLIC_SUPABASE_URL must use https when deployed.");
  }
  if (!present(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)) errors.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing.");

  // The secret key bypasses row-level security; it's for local integration tests only.
  if (deployed && present(env.SUPABASE_SECRET_KEY)) {
    errors.push("SUPABASE_SECRET_KEY must not be set on the deployed server. Remove it from the hosting environment.");
  }

  if (!present(env.ANTHROPIC_API_KEY)) warnings.push("ANTHROPIC_API_KEY is not set: AI features are turned off.");
  if (!present(env.WATCH_KEY_SECRET)) warnings.push("WATCH_KEY_SECRET is not set: Apple Watch Shortcuts are turned off.");
  else if (Buffer.from(env.WATCH_KEY_SECRET!.trim(), "base64").length !== 32) errors.push("WATCH_KEY_SECRET must be 32 bytes, base64 (openssl rand -base64 32).");
  if (!present(env.USDA_FDC_API_KEY)) warnings.push("USDA_FDC_API_KEY is not set: food search uses the rate-limited DEMO_KEY.");

  const vapid = [env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.CRON_SECRET].filter(present).length;
  if (vapid === 0) warnings.push("NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and CRON_SECRET are not set: reminders are turned off.");
  else if (vapid < 3) errors.push("Reminders are half configured: set all of NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and CRON_SECRET.");
  if (present(env.CRON_SECRET) && env.CRON_SECRET!.trim().length < 32) errors.push("CRON_SECRET must be at least 32 characters.");

  return { errors, warnings };
}

/** Vercel sets VERCEL_ENV to production, preview or development on its servers. */
export const isDeployed = (env: Env) => present(env.VERCEL_ENV);
