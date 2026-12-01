"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { devInboxUrl } from "@/lib/auth/devInbox";
import { safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";
import { credentialsSchema } from "@/lib/validation/auth";

export interface AuthState {
  error?: string;
  message?: string;
  /** Local development only: where confirmation emails actually arrive. */
  devInbox?: string | null;
  fieldErrors?: { email?: string; password?: string };
  email?: string;
}

function parseCredentials(formData: FormData) {
  const raw = { email: String(formData.get("email") ?? "").trim(), password: String(formData.get("password") ?? "") };
  const parsed = credentialsSchema.safeParse(raw);
  if (parsed.success) return { ok: true as const, data: parsed.data };
  const fieldErrors: AuthState["fieldErrors"] = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as "email" | "password";
    fieldErrors[key] ??= issue.message;
  }
  return { ok: false as const, state: { fieldErrors, email: raw.email } satisfies AuthState };
}

async function siteOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function logIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = parseCredentials(formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // Generic messages only: don't reveal whether an account exists.
    const message =
      error.code === "email_not_confirmed"
        ? "Please confirm your email first. Check your inbox for the link."
        : "Email or password is incorrect.";
    return { error: message, email: parsed.data.email, devInbox: error.code === "email_not_confirmed" ? devInboxUrl() : null };
  }

  redirect(safeNextPath(formData.get("next") as string | null));
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = parseCredentials(formData);
  if (!parsed.ok) return parsed.state;

  const supabase = await createClient();
  const origin = await siteOrigin();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${origin}/auth/confirm?next=/onboarding` },
  });

  if (error) {
    const message =
      error.code === "weak_password"
        ? "That password is too weak. Try a longer one."
        : "We couldn't create your account. Please try again.";
    return { error: message, email: parsed.data.email };
  }

  // Email confirmation disabled → we already have a session.
  if (data.session) redirect("/onboarding");

  return {
    message: "Check your email for a confirmation link. It finishes setting up your account.",
    email: parsed.data.email,
    devInbox: devInboxUrl(),
  };
}

export async function logOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
