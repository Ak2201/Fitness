import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { inputClasses } from "./input";

/**
 * A native `<select>` with the shared field look (spec 4.10) and a chevron. All `<select>` props pass through
 * (`id`, `name`, `value`, `onChange`, `aria-*`, …); `className` styles the select (e.g. `h-10` in a dense row),
 * `wrapperClassName` the wrapper.
 */
export function NativeSelect({ className, wrapperClassName, children, ...props }: ComponentProps<"select"> & { wrapperClassName?: string }) {
  return (
    <span className={cn("relative block min-w-0", wrapperClassName)}>
      <select data-slot="select" className={cn(inputClasses, "appearance-none truncate pr-10", className)} {...props}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
    </span>
  );
}
