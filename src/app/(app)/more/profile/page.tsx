import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, Mail, Palette, Ruler, type LucideIcon } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { getUserToday } from "@/lib/time/server";
import { getUnits } from "@/lib/units/queries";
import type { ProfileValues } from "@/lib/validation/profile";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { ProfileForm } from "./ProfileForm";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
      <Link href="/more" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> More
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">Your details and password.</p>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <ProfileContent />
      </Suspense>
    </div>
  );
}

async function ProfileContent() {
  const { supabase, userId, email } = await requireUser();
  const [{ data, error }, units, today] = await Promise.all([
    supabase.from("profiles").select("display_name, date_of_birth, sex, height_cm").eq("id", userId).maybeSingle(),
    getUnits(supabase, userId),
    getUserToday(),
  ]);
  if (error) logFailure("profile", "load", error);
  const initial: ProfileValues = {
    displayName: data?.display_name ?? null,
    dateOfBirth: data?.date_of_birth ?? null,
    sex: data?.sex === "male" || data?.sex === "female" ? data.sex : null,
    heightCm: data?.height_cm === null || data?.height_cm === undefined ? null : Number(data.height_cm),
  };

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
      <section aria-labelledby="email-title" className="flex min-w-0 items-center gap-3 rounded-3xl border bg-card p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-muted text-muted-foreground" aria-hidden>
          <Mail className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="email-title" className="text-sm text-muted-foreground">
            Email
          </h2>
          <p className="truncate font-medium">{email ?? "Not available"}</p>
        </div>
      </section>

      <ProfileForm initial={initial} today={today} preferFeet={units.weight === "lb"} />

      <ul className="divide-y overflow-hidden rounded-3xl border bg-card" aria-label="Related settings">
        <LinkRow href="/more/units" icon={Ruler} label="Units" />
        <LinkRow href="/more/appearance" icon={Palette} label="Appearance" />
      </ul>

      <ChangePasswordForm email={email} />
    </div>
  );
}

function LinkRow({ href, icon: Icon, label }: { href: string; icon: LucideIcon; label: string }) {
  return (
    <li>
      <Link href={href} className="flex items-center gap-3 px-4 py-3.5 text-sm transition-colors hover:bg-muted/50">
        <Icon className="size-5 text-muted-foreground" aria-hidden />
        <span className="flex-1 font-medium">{label}</span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  );
}
