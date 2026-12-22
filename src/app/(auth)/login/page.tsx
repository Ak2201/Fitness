import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { safeNextPath } from "@/lib/auth/paths";
import { logIn } from "../actions";
import { AuthForm } from "../AuthForm";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}

async function Login({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const nextParam = typeof params.next === "string" ? params.next : undefined;
  const notice =
    params.error === "confirm" ? "That confirmation link is invalid or has expired. Try logging in." : undefined;

  return <AuthForm mode="login" action={logIn} next={safeNextPath(nextParam)} notice={notice} />;
}
