import type { Metadata } from "next";
import { Suspense } from "react";
import { Mail, Palette, Ruler } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { IconTile } from "@/components/ui/icon-tile";
import { ListGroup, ListRow } from "@/components/ui/list";
import { requireUser } from "@/lib/auth/session";
import { logFailure } from "@/lib/log";
import { getUserToday } from "@/lib/time/server";
import { getUnits } from "@/lib/units/queries";
import type { ProfileValues } from "@/lib/validation/profile";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { ProfileForm } from "./ProfileForm";
import { pageGrid } from "../styles";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <div className={pageGrid}>
      <PageHeader title="Profile" description="Your details and password." back={{ href: "/more", label: "More" }} />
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
    <div className={pageGrid}>
      <section aria-labelledby="email-title" className="flex min-w-0 items-center gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card">
        <IconTile size="lg">
          <Mail />
        </IconTile>
        <div className="min-w-0 flex-1">
          <h2 id="email-title" className="text-[13px] leading-[18px] text-muted-foreground">
            Email
          </h2>
          <p className="truncate text-[15px] leading-5 font-medium">{email ?? "Not available"}</p>
        </div>
      </section>

      <ProfileForm initial={initial} today={today} preferFeet={units.weight === "lb"} />

      <ListGroup aria-label="Related settings">
        <ListRow href="/more/units" icon={<Ruler />} title="Units" />
        <ListRow href="/more/appearance" icon={<Palette />} title="Appearance" />
      </ListGroup>

      <ChangePasswordForm email={email} />
    </div>
  );
}
