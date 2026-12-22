"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";

/**
 * Bottom sheet built on the native <dialog> (focus trap, Esc to close, top layer); a centred dialog from md up.
 * Content is only rendered while open. Tapping the backdrop closes it.
 *
 * Props: `open`, `onClose`, `title` (the dialog's accessible name), `description?`, `children` (laid out as a
 * `grid gap-4` body). For a pinned footer, end the children with
 * `<div className="sticky bottom-0 -mx-4 -mb-4 border-t border-border/70 bg-card px-4 pt-3 pb-4">`.
 * Look (radius, shadow, backdrop, motion) lives in globals.css under `.sheet`.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  description,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Closes done by the effect's cleanup (unmounting, a hidden page, or React re-running effects in
  // development) must not report back as the user closing the sheet: the "close" event fires later,
  // after the sheet may have been opened again.
  const silentCloses = useRef(0);

  useEffect(() => {
    const d = ref.current;
    const silent = silentCloses;
    if (!d) return;
    if (open && !d.open) {
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
    } else if (!open && d.open) {
      if (typeof d.close === "function") d.close();
      else d.removeAttribute("open");
    }
    // Also close when the sheet is unmounted or its page is hidden after navigating away (Next keeps
    // the previous page around, hidden). A modal dialog left open there would block the new page.
    return () => {
      if (!d.open) return;
      if (typeof d.close === "function") {
        silent.current++;
        d.close();
      } else d.removeAttribute("open");
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onClose={() => {
        if (silentCloses.current > 0) {
          silentCloses.current--;
          return;
        }
        onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <>
          <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-border-strong/40" aria-hidden />
          <div className="sticky top-0 z-10 flex items-start justify-between gap-3 bg-card px-4 pt-3 pb-2">
            <div className="min-w-0 self-center">
              <h2 id={titleId} className="text-lg font-semibold">
                {title}
              </h2>
              {description && <p className="text-sm text-muted-foreground">{description}</p>}
            </div>
            <Button type="button" variant="ghost" size="icon" onClick={onClose} className="-mr-2 shrink-0 rounded-full text-muted-foreground" aria-label="Close">
              <X className="size-5" aria-hidden />
            </Button>
          </div>
          <div className="grid gap-4 px-4 pb-4">{children}</div>
        </>
      )}
    </dialog>
  );
}
