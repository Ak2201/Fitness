"use client";

import { Camera, Lock, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { removeExerciseImage, setExerciseImage } from "@/app/(app)/workout/exercises/imageActions";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";
import { reencodePhoto } from "@/components/workout/photos/reencode";
import { EXERCISE_IMAGE_BUCKET, exerciseImagePath } from "@/lib/exercises/images";
import { createClient } from "@/lib/supabase/client";

/**
 * Add, replace or remove the picture on one of your custom exercises. The picture is re-encoded here first (which
 * strips location and other metadata), uploaded to your own private folder, then linked by the server action.
 */
export function ExercisePictureEditor({ slug, userId, hasImage }: { slug: string; userId: string; hasImage: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const upload = (file: File) =>
    start(async () => {
      setMessage(null);
      try {
        const { blob } = await reencodePhoto(file);
        const path = exerciseImagePath(userId, crypto.randomUUID());
        const { error } = await createClient().storage.from(EXERCISE_IMAGE_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
        if (error) throw error;
        const r = await setExerciseImage({ slug, path });
        if (!r.ok) return setMessage({ ok: false, text: r.error });
        setMessage({ ok: true, text: hasImage ? "Picture replaced." : "Picture added." });
        router.refresh();
      } catch {
        setMessage({ ok: false, text: "Couldn't upload that picture. Check your connection and try again." });
      } finally {
        if (input.current) input.current.value = "";
      }
    });

  const remove = () =>
    start(async () => {
      setMessage(null);
      const r = await removeExerciseImage({ slug });
      setMessage(r.ok ? { ok: true, text: "Picture removed. The animated demo shows again." } : { ok: false, text: r.error });
      router.refresh();
    });

  return (
    <div className="grid gap-2">
      <p className="flex items-start gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden /> Your picture is private. Location data is removed before upload.
      </p>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
          <Camera aria-hidden /> {pending ? "Saving…" : hasImage ? "Replace picture" : "Add picture"}
        </Button>
        {hasImage && (
          <Button type="button" variant="ghost" disabled={pending} onClick={remove}>
            <Trash2 aria-hidden /> Remove picture
          </Button>
        )}
      </div>
      {message && (
        <StatusMessage tone={message.ok ? "success" : "error"} role={message.ok ? "status" : "alert"}>
          {message.text}
        </StatusMessage>
      )}
    </div>
  );
}
