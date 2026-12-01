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
  if (!present(env.USDA_FDC_API_KEY)) warnings.push("USDA_FDC_API_KEY is not set: food search uses the rate-limited DEMO_KEY.");

  return { errors, warnings };
}

/** Vercel sets VERCEL_ENV to production, preview or development on its servers. */
export const isDeployed = (env: Env) => present(env.VERCEL_ENV);
