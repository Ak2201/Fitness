import { CircleAlert } from "lucide-react";

/** Inline field error: icon + the message. Keeps `role="alert"` and the id the field's `aria-describedby` points at. */
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="flex items-start gap-1 text-[13px] leading-[18px] font-medium text-danger-text">
      <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      {message}
    </p>
  );
}
