"use client";

import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setExerciseArchived } from "@/app/(app)/workout/exercises/actions";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";
import { CustomExerciseForm, type EditableExercise } from "./CustomExerciseForm";
import { Sheet } from "./Sheet";

/**
 * Edit, archive or restore one of your custom exercises. Archiving hides it from pickers and the library list; its
 * logged sets, records and charts stay.
 */
export function CustomExerciseActions({
  exercise,
  archived,
  compact = false,
  onMessage,
}: {
  exercise: EditableExercise;
  archived: boolean;
  compact?: boolean;
  /** Show success messages somewhere that survives the refresh (archiving moves the row to another list). */
  onMessage?: (text: string) => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [message, setLocalMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const setMessage = (m: { tone: "success" | "error"; text: string } | null) => {
    if (m?.tone === "success" && onMessage) {
      setLocalMessage(null);
      onMessage(m.text);
    } else setLocalMessage(m);
  };
  const [pending, start] = useTransition();

  const toggleArchive = () => {
    setMessage(null);
    start(async () => {
      const r = await setExerciseArchived({ slug: exercise.slug, archived: !archived });
      if (!r.ok) return setMessage({ tone: "error", text: r.error });
      setMessage({
        tone: "success",
        text: archived ? `${exercise.name} restored. It's back in your exercise lists.` : `${exercise.name} archived. It's hidden from your lists; its history stays.`,
      });
      router.refresh();
    });
  };

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {!archived && (
          <Button type="button" variant="secondary" size={compact ? "default" : "lg"} onClick={() => setEditing(true)} aria-label={`Edit ${exercise.name}`}>
            <Pencil aria-hidden /> Edit
          </Button>
        )}
        <Button
          type="button"
          variant={archived ? "tonal" : "outline"}
          size={compact ? "default" : "lg"}
          onClick={toggleArchive}
          disabled={pending}
          aria-label={`${archived ? "Restore" : "Archive"} ${exercise.name}`}
        >
          {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
          {pending ? "Saving…" : archived ? "Restore" : "Archive"}
        </Button>
      </div>
      {message && (
        <StatusMessage tone={message.tone} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </StatusMessage>
      )}
      <Sheet open={editing} onClose={() => setEditing(false)} title="Edit exercise">
        <CustomExerciseForm
          mode={{
            kind: "edit",
            exercise,
            onDone: () => {
              setEditing(false);
              setMessage({ tone: "success", text: "Exercise saved." });
              router.refresh();
            },
          }}
          cancelLabel="Cancel"
          onCancel={() => setEditing(false)}
        />
      </Sheet>
    </div>
  );
}
