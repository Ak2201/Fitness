"use client";

import { formatBodyWeight, type WeightUnit } from "@/lib/units";
import { Camera, CircleAlert, Columns2, Lock, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { StatusMessage } from "@/components/ui/status";
import { shortDate } from "@/components/progress/ChartTooltip";
import { fitWithin, groupPhotosByDay } from "@/lib/progress/photos";
import { createClient } from "@/lib/supabase/client";
import { deletePhoto, recordPhoto } from "./actions";

export interface PhotoView {
  id: string;
  takenOn: string;
  pose: "front" | "side" | "back";
  url: string | null;
  width: number;
  height: number;
}
const POSES = ["front", "side", "back"] as const;
const POSE_LABEL = { front: "Front", side: "Side", back: "Back" } as const;

/**
 * Re-encodes the photo in the browser: max 1600 px, JPEG. Drawing to a canvas drops all metadata,
 * including the GPS location phones store in photos. EXIF rotation is applied first.
 */
async function prepare(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const size = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
  if (!blob) throw new Error("encode");
  return { blob, ...size };
}

export function Photos({
  photos,
  userId,
  today,
  weights,
  unit = "kg",
}: {
  photos: PhotoView[];
  userId: string;
  today: string;
  weights: { date: string; weightKg: number }[];
  unit?: WeightUnit;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pose, setPose] = useState<(typeof POSES)[number]>("front");
  const [date, setDate] = useState(today);
  const [open, setOpenState] = useState<PhotoView | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const setOpen = (p: PhotoView | null) => {
    setConfirmDelete(false);
    setOpenState(p);
  };
  const [comparing, setComparing] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const days = useMemo(() => groupPhotosByDay(photos), [photos]);
  const [before, setBefore] = useState<string | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [comparePose, setComparePose] = useState<(typeof POSES)[number]>("front");

  /** Weight on or up to 3 days before a date, to show next to a photo. */
  const weightNear = (d: string) => weights.filter((w) => w.date <= d && w.date >= shiftDays(d, -3)).sort((a, b) => b.date.localeCompare(a.date))[0]?.weightKg;

  const upload = (file: File) =>
    start(async () => {
      setMessage(null);
      try {
        const { blob, width, height } = await prepare(file);
        const path = `${userId}/${crypto.randomUUID()}.jpg`;
        const { error } = await createClient().storage.from("progress-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (error) throw error;
        const r = await recordPhoto({ path, takenOn: date, pose, width, height });
        if (!r.ok) return setMessage({ ok: false, text: r.error });
        setMessage({ ok: true, text: `${POSE_LABEL[pose]} photo saved.` });
        router.refresh();
      } catch {
        setMessage({ ok: false, text: "Couldn't upload that photo. Check your connection and try again." });
      } finally {
        if (input.current) input.current.value = "";
      }
    });

  const remove = (id: string) =>
    start(async () => {
      const r = await deletePhoto({ id });
      setOpen(null);
      if (!r.ok) setMessage({ ok: false, text: r.error });
      router.refresh();
    });

  const pick = (day: string | null) => photos.find((p) => p.takenOn === day && p.pose === comparePose);
  const oldest = days.at(-1)?.date ?? null;
  const newest = days[0]?.date ?? null;

  return (
    <section className="grid gap-4 rounded-2xl border border-border/70 bg-card p-4 shadow-card" aria-labelledby="photos-h">
      <div className="flex items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <h2 id="photos-h" className="text-base font-semibold">
            Progress photos
          </h2>
          <p className="flex items-start gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden /> Private to you. Location data is removed before upload.
          </p>
        </div>
        {days.length >= 2 && (
          <Button
            size="sm"
            variant="outline"
            className="relative after:absolute after:-inset-1 aria-pressed:border-transparent aria-pressed:bg-foreground aria-pressed:text-background"
            onClick={() => {
              setComparing((c) => !c);
              setBefore(oldest);
              setAfter(newest);
            }}
            aria-pressed={comparing}
          >
            <Columns2 aria-hidden /> Compare
          </Button>
        )}
      </div>

      {comparing && (
        <div className="grid gap-3 rounded-xl bg-surface-2 p-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Before
              <NativeSelect value={before ?? ""} onChange={(e) => setBefore(e.target.value)} className="font-normal">
                {days.map((d) => (
                  <option key={d.date} value={d.date}>
                    {shortDate(d.date)}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              After
              <NativeSelect value={after ?? ""} onChange={(e) => setAfter(e.target.value)} className="font-normal">
                {days.map((d) => (
                  <option key={d.date} value={d.date}>
                    {shortDate(d.date)}
                  </option>
                ))}
              </NativeSelect>
            </label>
          </div>
          <div role="radiogroup" aria-label="Pose to compare" className={segmentedList}>
            {POSES.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={comparePose === p} onClick={() => setComparePose(p)} className={segmentedItem(comparePose === p)}>
                {POSE_LABEL[p]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[before, after].map((day, i) => {
              const p = pick(day);
              const kg = day ? weightNear(day) : undefined;
              return (
                <figure key={i} className="grid min-w-0 gap-1.5">
                  {p?.url ? (
                    /* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage */
                    <img src={p.url} alt={`${POSE_LABEL[comparePose]} photo, ${day ? shortDate(day) : ""}`} className="aspect-[3/4] w-full rounded-xl bg-surface-3 object-cover" />
                  ) : (
                    <div className="grid aspect-[3/4] place-items-center rounded-xl border border-dashed border-border-strong/50 px-2 text-center text-[13px] leading-[18px] text-muted-foreground">No {comparePose} photo</div>
                  )}
                  <figcaption className="text-center text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                    {i === 0 ? "Before" : "After"} · {day ? shortDate(day) : "–"}
                    {kg !== undefined && ` · ${formatBodyWeight(kg, unit)}`}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-3 rounded-xl bg-surface-2 p-3">
        <div role="radiogroup" aria-label="Pose" className={segmentedList}>
          {POSES.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={pose === p} onClick={() => setPose(p)} className={segmentedItem(pose === p)}>
              {POSE_LABEL[p]}
            </button>
          ))}
        </div>
        <label className="grid min-w-0 gap-1">
          <span className="sr-only">Date taken</span>
          <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} aria-label="Date taken" />
        </label>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          className="sr-only"
          id="photo-input"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
          }}
        />
        <Button type="button" size="lg" disabled={pending} onClick={() => input.current?.click()}>
          <Camera aria-hidden /> {pending ? "Uploading…" : `Add ${POSE_LABEL[pose].toLowerCase()} photo`}
        </Button>
        <p className="text-[13px] leading-[18px] text-muted-foreground">Same spot, light and time of day each time makes changes easier to see. Every 2–4 weeks is plenty.</p>
      </div>

      {days.length === 0 ? (
        <EmptyState icon={Camera} compact>
          No photos yet.
        </EmptyState>
      ) : (
        <ul className="grid gap-4">
          {days.map((d) => (
            <li key={d.date} className="grid gap-2">
              <p className="type-overline text-muted-foreground">{shortDate(d.date)}</p>
              <div className="grid grid-cols-3 gap-2">
                {d.photos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setOpen(p)}
                    className="overflow-hidden rounded-xl bg-surface-2 transition-transform duration-(--dur-fast) active:scale-[0.98]"
                    aria-label={`Open ${p.pose} photo from ${shortDate(p.takenOn)}`}
                  >
                    {p.url ? (
                      /* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage */
                      <img src={p.url} alt="" className="aspect-[3/4] w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="aspect-[3/4] w-full bg-surface-2" />
                    )}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {message &&
        (message.ok ? (
          <StatusMessage tone="success" role="status">
            {message.text}
          </StatusMessage>
        ) : (
          <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-danger-soft p-3.5 text-sm">
            <CircleAlert className="mt-px size-[18px] shrink-0 text-danger-text" aria-hidden />
            <span className="min-w-0">{message.text}</span>
          </p>
        ))}

      {open && (
        <div role="dialog" aria-modal="true" aria-label={`${POSE_LABEL[open.pose]} photo, ${shortDate(open.takenOn)}`} className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4">
          {open.url && (
            /* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage */
            <img src={open.url} alt={`${POSE_LABEL[open.pose]} photo, ${shortDate(open.takenOn)}`} className="max-h-[80vh] max-w-full rounded-lg object-contain" />
          )}
          <div className="absolute top-4 right-4 flex gap-2">
            {confirmDelete ? (
              <button type="button" onClick={() => remove(open.id)} disabled={pending} className="h-11 rounded-full bg-destructive px-4 text-sm font-semibold text-destructive-foreground disabled:opacity-45">
                Delete permanently
              </button>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="grid size-11 place-items-center rounded-full bg-white/15 text-white" aria-label="Delete this photo">
                <Trash2 className="size-5" aria-hidden />
              </button>
            )}
            <button type="button" onClick={() => setOpen(null)} className="grid size-11 place-items-center rounded-full bg-white/15 text-white" aria-label="Close">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <p className="absolute bottom-6 text-sm text-white/80">
            {POSE_LABEL[open.pose]} · {shortDate(open.takenOn)}
          </p>
        </div>
      )}
    </section>
  );
}

function shiftDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
