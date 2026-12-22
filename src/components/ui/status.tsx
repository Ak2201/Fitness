import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  success: { cls: "bg-success-soft text-success-text", Icon: CircleCheck },
  error: { cls: "bg-danger-soft text-danger-text", Icon: CircleAlert },
  warning: { cls: "bg-warning-soft text-warning-text", Icon: TriangleAlert },
  info: { cls: "bg-info-soft text-info-text", Icon: Info },
} as const;

/**
 * Inline save / confirm feedback as a pill (spec 4.12). Place it directly above the submit button of its form, or
 * directly under the control that caused it.
 * - `tone`: success | error | warning | info.
 * - `role`: pass through whatever the element being replaced has today (`"status"` or `"alert"`). None is added by
 *   default: tests count `role="status"` elements, so never add one where there was none.
 * - `id` and `aria-live` pass through. Multi-line or blocking messages use `Alert` instead.
 */
export function StatusMessage({
  tone,
  children,
  role,
  className,
  ...rest
}: {
  tone: keyof typeof TONES;
  children: ReactNode;
  role?: "status" | "alert";
  className?: string;
  id?: string;
  "aria-live"?: "polite" | "assertive" | "off";
}) {
  const { cls, Icon } = TONES[tone];
  return (
    <p role={role} className={cn("animate-fade-up inline-flex w-fit max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-[13px] leading-[18px] font-medium", cls, className)} {...rest}>
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
