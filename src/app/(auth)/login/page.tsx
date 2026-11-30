import type { Metadata } from "next";
import { safeNextPath } from "@/lib/auth/paths";
import { logIn } from "../actions";
import { AuthForm } from "../AuthForm";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const nextParam = typeof params.next === "string" ? params.next : undefined;
  const notice =
    params.error === "confirm" ? "That confirmation link is invalid or has expired. Try logging in." : undefined;

  return <AuthForm mode="login" action={logIn} next={safeNextPath(nextParam)} notice={notice} />;
}
