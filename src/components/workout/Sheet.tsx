"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

/**
 * Bottom sheet built on the native <dialog> (focus trap, Esc to close, top layer). Content is only
 * rendered while open. Tapping the backdrop closes it.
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
        <div className="grid gap-4 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-muted" aria-hidden />
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id={titleId} className="text-lg font-semibold">
                {title}
              </h2>
              {description && <p className="text-sm text-muted-foreground">{description}</p>}
            </div>
            <button type="button" onClick={onClose} className="-mr-1 grid size-9 place-items-center rounded-full hover:bg-muted" aria-label="Close">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
