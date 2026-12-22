"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookmarkPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";
import { saveSharedRoutine } from "@/app/(app)/workout/routines/share-actions";

/** Signed in: copies the shared routine into your routines, then opens your copy. */
export function SaveSharedButton({ token }: { token: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const save = () =>
    start(async () => {
      setError(null);
      const r = await saveSharedRoutine({ token });
      if (!r.ok) return setError(r.error);
      router.push(`/workout/routines/${r.id}`);
    });

  return (
    <div className="grid gap-2">
      <div aria-live="polite">{error && <StatusMessage tone="error">{error}</StatusMessage>}</div>
      <Button type="button" size="xl" className="w-full" onClick={save} disabled={pending}>
        <BookmarkPlus aria-hidden /> {pending ? "Saving…" : "Save to my routines"}
      </Button>
    </div>
  );
}
