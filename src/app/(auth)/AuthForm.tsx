"use client";

import Link from "next/link";
import { CircleAlert, Info, MailCheck } from "lucide-react";
import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthState } from "./actions";

interface Props {
  mode: "login" | "signup";
  action: (prev: AuthState, formData: FormData) => Promise<AuthState>;
  next?: string;
  notice?: string;
}

const COPY = {
  login: {
    title: "Welcome back",
    description: "Log in to see today's plan.",
    submit: "Log in",
    pending: "Logging in…",
    switchText: "New here?",
    switchLink: "Create an account",
    switchHref: "/signup",
  },
  signup: {
    title: "Create your account",
    description: "Takes a minute. Next you'll set up your plan.",
    submit: "Create account",
    pending: "Creating account…",
    switchText: "Already have an account?",
    switchLink: "Log in",
    switchHref: "/login",
  },
} as const;

/** 24 px padding all round (the default card pads 16 px). */
const CARD = "[--card-spacing:--spacing(6)]";
const LINK = "inline-flex min-h-11 items-center rounded-md text-sm font-medium text-brand-text underline-offset-4 hover:underline";
const ERROR = "text-[13px] leading-[18px] font-medium text-danger-text";

export function AuthForm({ mode, action, next, notice }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const copy = COPY[mode];

  if (state.message) {
    return (
      <Card className={CARD}>
        <CardHeader>
          <IconTile size="lg" tone="brand" className="mb-2">
            <MailCheck />
          </IconTile>
          <CardTitle className="text-xl leading-7">Check your inbox</CardTitle>
          <CardDescription>{state.message}</CardDescription>
          {state.devInbox && <DevInboxHint url={state.devInbox} />}
        </CardHeader>
        <CardContent>
          <Link href="/login" className={LINK}>
            Back to log in
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={CARD}>
      <CardHeader>
        <CardTitle className="text-xl leading-7">{copy.title}</CardTitle>
        <CardDescription>{copy.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="grid gap-4" noValidate>
          {next && <input type="hidden" name="next" value={next} />}

          {(state.error || notice) && (
            <Alert variant={state.error ? "destructive" : "default"} role="alert">
              {state.error ? <CircleAlert aria-hidden /> : <Info aria-hidden />}
              <AlertDescription className="text-foreground">
                {state.error ?? notice}
                {state.devInbox && <DevInboxHint url={state.devInbox} />}
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              defaultValue={state.email}
              aria-invalid={Boolean(state.fieldErrors?.email)}
              aria-describedby={state.fieldErrors?.email ? "email-error" : undefined}
            />
            {state.fieldErrors?.email && (
              <p id="email-error" className={ERROR}>
                {state.fieldErrors.email}
              </p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={8}
              aria-invalid={Boolean(state.fieldErrors?.password)}
              aria-describedby={state.fieldErrors?.password ? "password-error" : "password-hint"}
            />
            {state.fieldErrors?.password ? (
              <p id="password-error" className={ERROR}>
                {state.fieldErrors.password}
              </p>
            ) : (
              mode === "signup" && (
                <p id="password-hint" className="text-[13px] leading-[18px] text-muted-foreground">
                  At least 8 characters.
                </p>
              )
            )}
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? copy.pending : copy.submit}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {copy.switchText}{" "}
          <Link href={copy.switchHref} className={LINK}>
            {copy.switchLink}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

/** Local development: confirmation emails land in the Mailpit test inbox, not a real mailbox. */
function DevInboxHint({ url }: { url: string }) {
  return (
    <p className="mt-2 text-sm">
      Running locally: the email is in the{" "}
      <a href={url} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-4">
        test inbox ({url.replace("http://", "")})
      </a>
      , not your real email.
    </p>
  );
}
