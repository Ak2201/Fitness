"use client";

import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RoutineMenu } from "./RoutineMenu";

/** The "…" button on a routine's page. */
export function RoutineOptionsButton({ routine, folders }: { routine: { id: string; name: string; folderId: string | null }; folders: readonly { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" className="h-9" onClick={() => setOpen(true)} aria-label={`${routine.name} options`}>
        <MoreHorizontal aria-hidden />
      </Button>
      {open && <RoutineMenu routine={routine} folders={folders} onClose={() => setOpen(false)} afterDelete="/workout" />}
    </>
  );
}
