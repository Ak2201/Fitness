import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { getUnits } from "@/lib/units/queries";
import { getUserToday } from "@/lib/time/server";
import { Measurements } from "./Measurements";
import { Photos, type PhotoView } from "./Photos";

export const metadata: Metadata = { title: "Body" };
const num = (v: number | string | null) => (v === null ? null : Number(v));

export default function BodyPage() {
  return (
    <div className="grid gap-5">
      <Link href="/progress" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Progress
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Body</h1>
        <p className="mt-1 text-sm text-muted-foreground">The scale is one signal. The tape and photos show changes the scale misses.</p>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <BodyContent />
      </Suspense>
    </div>
  );
}

async function BodyContent() {
  const { supabase, userId } = await requireUser();
  const [today, { data: measurements }, { data: photos }, { data: weights }, units] = await Promise.all([
    getUserToday(),
    supabase.from("body_measurements").select("*").order("measured_on", { ascending: false }).limit(365),
    supabase.from("progress_photos").select("id, taken_on, pose, storage_path, width, height").order("taken_on", { ascending: false }).limit(150),
    supabase.from("body_metrics").select("measured_on, weight_kg").order("measured_on", { ascending: false }).limit(730),
    getUnits(supabase, userId),
  ]);

  // Private bucket: short-lived links (10 minutes), made fresh on every visit.
  const paths = (photos ?? []).map((p) => p.storage_path);
  const { data: signed } = paths.length ? await supabase.storage.from("progress-photos").createSignedUrls(paths, 600) : { data: [] };
  const urlFor = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));

  const photoViews: PhotoView[] = (photos ?? []).map((p) => ({
    id: p.id,
    takenOn: p.taken_on,
    pose: p.pose as PhotoView["pose"],
    url: urlFor.get(p.storage_path) ?? null,
    width: p.width,
    height: p.height,
  }));

  return (
    <>
      <Measurements
        today={today}
        rows={(measurements ?? []).map((m) => ({
          id: m.id,
          date: m.measured_on,
          waist: num(m.waist_cm),
          chest: num(m.chest_cm),
          hips: num(m.hips_cm),
          arm: num(m.arm_cm),
          thigh: num(m.thigh_cm),
          neck: num(m.neck_cm),
        }))}
      />
      <Photos photos={photoViews} userId={userId} today={today} unit={units.weight} weights={(weights ?? []).map((w) => ({ date: w.measured_on, weightKg: Number(w.weight_kg) }))} />
    </>
  );
}
