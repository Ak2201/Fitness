import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { inputClasses } from "./input";

/** A `<textarea>` with the shared field look (spec 4.10); at least 96 px tall. All textarea props pass through. */
export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn(inputClasses, "h-auto min-h-24 py-3", className)} {...props} />;
}
