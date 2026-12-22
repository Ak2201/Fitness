"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DragList, type DragItem } from "./DragList";
import { Sheet } from "./Sheet";

/**
 * Put exercises in a new order: a compact list (so long exercise cards don't get in the way) that
 * you drag by the grip or move with the arrow buttons. Nothing changes until Save.
 */
export function ReorderSheet({
  open,
  items,
  onClose,
  onSave,
  pending = false,
  error = null,
}: {
  open: boolean;
  items: readonly DragItem[];
  onClose: () => void;
  onSave: (keys: string[]) => void;
  pending?: boolean;
  error?: string | null;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Reorder exercises" description="Drag the grip, or use the arrows.">
      {open && <ReorderBody items={items} onClose={onClose} onSave={onSave} pending={pending} error={error} />}
    </Sheet>
  );
}

function ReorderBody({
  items,
  onClose,
  onSave,
  pending,
  error,
}: {
  items: readonly DragItem[];
  onClose: () => void;
  onSave: (keys: string[]) => void;
  pending: boolean;
  error: string | null;
}) {
  const [order, setOrder] = useState<DragItem[]>(() => [...items]);
  const changed = order.some((x, i) => x.key !== items[i]?.key);
  return (
    <div className="grid gap-4">
      <DragList items={order} onChange={setOrder} />
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-text">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" size="lg" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button size="lg" onClick={() => (changed ? onSave(order.map((x) => x.key)) : onClose())} disabled={pending}>
          {pending ? "Saving…" : "Save order"}
        </Button>
      </div>
    </div>
  );
}
