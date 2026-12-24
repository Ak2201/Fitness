import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { BodyEstimatesCard } from "@/components/progress/BodyEstimatesCard";
import { ageFromDob } from "@/lib/nutrition";
import { bodyEstimates } from "@/lib/progress/bodyEstimates";
import { parseLengthUnit, type MeasurementRow } from "@/lib/progress/measurements";
import { getUnits } from "@/lib/units/queries";
import { getUserToday } from "@/lib/time/server";
import { Measurements } from "./Measurements";
import { Photos, type PhotoView } from "./Photos";

export const metadata: Metadata = { title: "Body" };
const num = (v: number | string | null) => (v === null ? null : Number(v));

export default function BodyPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Body" back={{ href: "/progress", label: "Progress" }} description="The scale is one signal. The tape and photos show changes the scale misses." />
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <BodyContent />
      </Suspense>
    </div>
  );
}

async function BodyContent() {
  const { supabase, userId } = await requireUser();
  const [today, { data: measurements }, { data: photos }, { data: weights }, units, { data: lengths }] = await Promise.all([
    getUserToday(),
    supabase.from("body_measurements").select("*").order("measured_on", { ascending: false }).limit(365),
    supabase.from("progress_photos").select("id, taken_on, pose, storage_path, width, height").order("taken_on", { ascending: false }).limit(150),
    supabase.from("body_metrics").select("measured_on, weight_kg, body_fat_pct").order("measured_on", { ascending: false }).limit(730),
    getUnits(supabase, userId),
    supabase.from("profiles").select("length_unit, sex, height_cm, date_of_birth").eq("id", userId).maybeSingle(),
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

  const rows: (MeasurementRow & { id: string })[] = (measurements ?? []).map((m) => ({
    id: m.id,
    date: m.measured_on,
    waist: num(m.waist_cm),
    chest: num(m.chest_cm),
    hips: num(m.hips_cm),
    arm: num(m.arm_cm),
    thigh: num(m.thigh_cm),
    neck: num(m.neck_cm),
    shoulders: num(m.shoulders_cm),
    forearm: num(m.forearm_cm),
    calf: num(m.calf_cm),
  }));
  // Worked out here from logged rows on every visit; nothing stored.
  const dob = lengths?.date_of_birth ?? null;
  const estimates = bodyEstimates({
    sex: lengths?.sex === "male" || lengths?.sex === "female" ? lengths.sex : null,
    heightCm: num(lengths?.height_cm ?? null),
    ageYears: dob && dob <= today ? ageFromDob(dob, today) : null,
    weighIns: (weights ?? []).map((w) => ({ date: w.measured_on, weightKg: Number(w.weight_kg), bodyFatPct: num(w.body_fat_pct) })),
    measurements: rows,
  });

  return (
    <>
      <Measurements today={today} unit={parseLengthUnit(lengths?.length_unit)} rows={rows} />
      <BodyEstimatesCard estimates={estimates} unit={units.weight} />
      <Photos photos={photoViews} userId={userId} today={today} unit={units.weight} weights={(weights ?? []).map((w) => ({ date: w.measured_on, weightKg: Number(w.weight_kg) }))} />
    </>
  );
}
