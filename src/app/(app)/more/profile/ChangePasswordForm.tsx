"use client";

import { useState, useTransition } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { changePasswordSchema } from "@/lib/validation/profile";
import { forgetWatchesAfterPasswordChange } from "./actions";
import { verifyCurrentPassword } from "./verifyPassword";

type Field = "currentPassword" | "newPassword" | "confirmPassword";

/** Friendly text for Supabase's password errors (codes only; nothing about the password itself). */
function updateErrorText(code: string | undefined): string {
  if (code === "same_password") return "Pick a password different from your current one.";
  if (code === "weak_password") return "That password is too easy to guess. Try a longer one.";
  if (code === "reauthentication_needed") return "Please log out and back in, then try again.";
  return "Couldn't change your password. Please try again.";
}

/** Change password: the current one is checked first, then the new one is saved on this browser's session. */
export function ChangePasswordForm({ email }: { email: string | null }) {
  const [values, setValues] = useState<Record<Field, string>>({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const set = (f: Field) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [f]: e.target.value }));
  const clear = () => setValues({ currentPassword: "", newPassword: "", confirmPassword: "" });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) {
      const errs: Partial<Record<Field, string>> = {};
      for (const issue of parsed.error.issues) errs[issue.path[0] as Field] ??= issue.message;
      setFieldErrors(errs);
      return;
    }
    setFieldErrors({});
    if (!email) return setMessage({ ok: false, text: "Couldn't read your email. Log out and back in, then try again." });
    const { currentPassword, newPassword } = parsed.data;
    start(async () => {
      const check = await verifyCurrentPassword(email, currentPassword);
      if (check !== "ok") {
        clear();
        if (check === "wrong") setFieldErrors({ currentPassword: "That isn't your current password." });
        else setMessage({ ok: false, text: "Couldn't check your password. Check your connection and try again." });
        return;
      }
      const { error } = await createClient().auth.updateUser({ password: newPassword });
      clear();
      if (error) return setMessage({ ok: false, text: updateErrorText(error.code) });
      // Every other session has just ended, including a paired Apple Watch and Watch Shortcut keys.
      const { removed } = await forgetWatchesAfterPasswordChange().catch(() => ({ removed: 0 }));
      setMessage({
        ok: true,
        text: removed
          ? "Password changed. Your Apple Watch and Watch Shortcuts were signed out: set them up again in More → Apple Watch."
          : "Password changed.",
      });
    });
  };

  const field = (f: Field, label: string, autoComplete: string, hint?: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`pw-${f}`}>{label}</Label>
      <Input
        id={`pw-${f}`}
        type="password"
        autoComplete={autoComplete}
        value={values[f]}
        onChange={set(f)}
        className="h-11"
        aria-invalid={fieldErrors[f] ? true : undefined}
        aria-describedby={fieldErrors[f] ? `pw-${f}-error` : hint ? `pw-${f}-hint` : undefined}
        maxLength={72}
      />
      {hint && !fieldErrors[f] && (
        <p id={`pw-${f}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {fieldErrors[f] && (
        <p id={`pw-${f}-error`} role="alert" className="text-sm text-destructive">
          {fieldErrors[f]}
        </p>
      )}
    </div>
  );

  return (
    <section aria-labelledby="pw-title" className="rounded-3xl border bg-card p-4">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand-text" aria-hidden>
          <KeyRound className="size-5" />
        </span>
        <div>
          <h2 id="pw-title" className="font-semibold">
            Change password
          </h2>
          <p className="text-sm text-muted-foreground">You&apos;ll stay logged in here.</p>
        </div>
      </div>
      <form onSubmit={submit} noValidate className="grid gap-4">
        {/* Helps password managers match the account. */}
        <input type="email" name="username" autoComplete="username" value={email ?? ""} readOnly hidden />
        {field("currentPassword", "Current password", "current-password")}
        {field("newPassword", "New password", "new-password", "At least 8 characters.")}
        {field("confirmPassword", "Type the new password again", "new-password")}
        <p className="text-sm text-muted-foreground">
          Changing it logs out your other devices, including a paired Apple Watch and Watch Shortcuts (you set those up again in More → Apple Watch).
        </p>
        {message && (
          <p role={message.ok ? "status" : "alert"} className={cn("text-sm", message.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}>
            {message.text}
          </p>
        )}
        <Button type="submit" className="h-11 bg-brand text-brand-foreground hover:bg-brand/90" disabled={pending}>
          {pending ? "Changing…" : "Change password"}
        </Button>
      </form>
    </section>
  );
}
