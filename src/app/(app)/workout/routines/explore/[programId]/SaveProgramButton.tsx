"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { BookmarkPlus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";
import { saveProgramToRoutines } from "../actions";

/** "Save to my routines": copies the program into a new folder (once per tap; the button waits while saving). */
export function SaveProgramButton({ programId, programName }: { programId: string; programName: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ ok: true } | { ok: false; error: string } | null>(null);

  const save = () =>
    start(async () => {
      const r = await saveProgramToRoutines({ programId });
      setResult(r.ok ? { ok: true } : r);
    });

  return (
    <div className="grid gap-2">
      <div aria-live="polite">
        {result?.ok && <StatusMessage tone="success">Saved to your routines in the folder &ldquo;{programName}&rdquo;.</StatusMessage>}
        {result && !result.ok && <StatusMessage tone="error">{result.error}</StatusMessage>}
      </div>
      {result?.ok ? (
        <Link href="/workout" className={buttonVariants({ variant: "tonal", size: "xl", className: "w-full" })}>
          See my routines
        </Link>
      ) : (
        <Button type="button" size="xl" className="w-full" onClick={save} disabled={pending}>
          <BookmarkPlus aria-hidden /> {pending ? "Saving…" : "Save to my routines"}
        </Button>
      )}
    </div>
  );
}
