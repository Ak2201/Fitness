"use client";

import { Camera, ChevronLeft, ChevronRight, Lock, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { addWorkoutPhoto, deleteWorkoutPhoto } from "@/app/(app)/workout/history/photoActions";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";
import { cardSurface } from "@/components/workout/StatCell";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { MAX_WORKOUT_PHOTOS, WORKOUT_PHOTO_BUCKET, workoutPhotoPath } from "@/lib/workouts/photos";
import { reencodePhoto } from "./reencode";

export interface WorkoutPhotoView {
  id: string;
  /** 10-minute signed link (null if signing failed). */
  url: string | null;
  width: number | null;
  height: number | null;
}

const viewerButton = "grid size-11 place-items-center rounded-full bg-white/15 text-white outline-none hover:bg-white/25 focus-visible:ring-3 focus-visible:ring-white/70 disabled:opacity-45";

/**
 * Photos on a finished workout: add from the camera or the photo library (the system picker offers both), up to 6.
 * Each photo is re-encoded here first, which strips location and other metadata, then uploaded to the user's own
 * private folder. Thumbnails open a viewer with previous/next and a two-step delete.
 */
export function WorkoutPhotoGallery({ workoutId, userId, photos }: { workoutId: string; userId: string; photos: WorkoutPhotoView[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const full = photos.length >= MAX_WORKOUT_PHOTOS;

  const upload = (file: File) =>
    start(async () => {
      setMessage(null);
      try {
        const { blob, width, height } = await reencodePhoto(file);
        const path = workoutPhotoPath(userId, crypto.randomUUID());
        const { error } = await createClient().storage.from(WORKOUT_PHOTO_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (error) throw error;
        const r = await addWorkoutPhoto({ workoutId, path, width, height });
        if (!r.ok) return setMessage({ ok: false, text: r.error });
        setMessage({ ok: true, text: "Photo added." });
        router.refresh();
      } catch {
        setMessage({ ok: false, text: "Couldn't upload that photo. Check your connection and try again." });
      } finally {
        if (input.current) input.current.value = "";
      }
    });

  const remove = (id: string) =>
    start(async () => {
      const r = await deleteWorkoutPhoto({ id });
      setOpenIndex(null);
      setMessage(r.ok ? { ok: true, text: "Photo deleted." } : { ok: false, text: r.error });
      router.refresh();
    });

  return (
    <section className={cn(cardSurface, "grid gap-3 p-4")} aria-labelledby="workout-photos-h">
      <SectionHeader
        id="workout-photos-h"
        title="Photos"
        count={photos.length > 0 ? `${photos.length} of ${MAX_WORKOUT_PHOTOS}` : undefined}
      />
      <p className="flex items-start gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden /> Private to you. Location data is removed before upload.
      </p>

      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2" aria-label="Workout photos">
          {photos.map((p, i) => (
            <li key={p.id} className="min-w-0">
              <button
                type="button"
                data-photo-thumb={i}
                onClick={() => setOpenIndex(i)}
                className="block w-full overflow-hidden rounded-xl bg-surface-2 outline-none transition-transform duration-(--dur-fast) focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
                aria-label={`Open photo ${i + 1} of ${photos.length}`}
              >
                {p.url ? (
                  /* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage */
                  <img src={p.url} alt="" className="aspect-square w-full object-cover" loading="lazy" />
                ) : (
                  <div className="aspect-square w-full bg-surface-2" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        id="workout-photo-input"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
        }}
      />
      {full ? (
        <p className="text-[13px] leading-[18px] text-muted-foreground">That&apos;s the most for one workout. Delete one to add another.</p>
      ) : (
        <Button type="button" variant="outline" size="lg" className="w-full" disabled={pending} onClick={() => input.current?.click()}>
          <Camera aria-hidden /> {pending ? "Uploading…" : "Add photo"}
        </Button>
      )}

      {message && (
        <StatusMessage tone={message.ok ? "success" : "error"} role={message.ok ? "status" : "alert"}>
          {message.text}
        </StatusMessage>
      )}

      {openIndex !== null && photos[openIndex] && (
        <PhotoViewer
          photos={photos}
          index={openIndex}
          onIndex={setOpenIndex}
          onClose={() => {
            const i = openIndex;
            setOpenIndex(null);
            // Give focus back to the thumbnail that opened the viewer.
            requestAnimationFrame(() => document.querySelector<HTMLButtonElement>(`[data-photo-thumb="${i}"]`)?.focus());
          }}
          onDelete={remove}
          pending={pending}
        />
      )}
    </section>
  );
}

function PhotoViewer({
  photos,
  index,
  onIndex,
  onClose,
  onDelete,
  pending,
}: {
  photos: WorkoutPhotoView[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  onDelete: (id: string) => void;
  pending: boolean;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  const photo = photos[index];
  const label = `Photo ${index + 1} of ${photos.length}`;
  const go = (step: number) => {
    setConfirming(false);
    onIndex((index + step + photos.length) % photos.length);
  };

  useEffect(() => {
    closeButton.current?.focus();
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowRight" && photos.length > 1) go(1);
    else if (e.key === "ArrowLeft" && photos.length > 1) go(-1);
    else if (e.key === "Tab") {
      // Keep focus inside the viewer.
      const items = [...(dialog.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? [])];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div ref={dialog} role="dialog" aria-modal="true" aria-label={label} onKeyDown={onKeyDown} className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4">
      {photo.url ? (
        /* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage */
        <img src={photo.url} alt={`Workout photo ${index + 1} of ${photos.length}`} className="max-h-[78vh] max-w-full rounded-lg object-contain" />
      ) : (
        <p className="text-sm text-white/80">This photo couldn&apos;t be loaded. Close and reopen the workout to try again.</p>
      )}
      <div className="absolute top-4 right-4 flex gap-2">
        {confirming ? (
          <button type="button" onClick={() => onDelete(photo.id)} disabled={pending} className="h-11 rounded-full bg-destructive px-4 text-sm font-semibold text-destructive-foreground outline-none focus-visible:ring-3 focus-visible:ring-white/70 disabled:opacity-45">
            {pending ? "Deleting…" : "Delete permanently"}
          </button>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className={viewerButton} aria-label="Delete this photo">
            <Trash2 className="size-5" aria-hidden />
          </button>
        )}
        <button ref={closeButton} type="button" onClick={onClose} className={viewerButton} aria-label="Close">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      {photos.length > 1 && (
        <div className="absolute inset-x-4 bottom-6 flex items-center justify-between gap-3">
          <button type="button" onClick={() => go(-1)} className={viewerButton} aria-label="Previous photo">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <p className="text-sm text-white/80 tabular-nums" aria-live="polite">
            {index + 1} / {photos.length}
          </p>
          <button type="button" onClick={() => go(1)} className={viewerButton} aria-label="Next photo">
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
