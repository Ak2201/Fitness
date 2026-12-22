import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

/**
 * The shared field look (spec 4.10): 48 px tall, 16 px text at every width (iOS zooms below 16), a control outline
 * that passes 3:1, brand focus ring. Also used by NativeSelect and Textarea.
 */
const inputClasses =
  "h-12 w-full min-w-0 rounded-lg border border-input bg-card px-3.5 py-1 text-base text-foreground transition-[border-color,box-shadow] duration-(--dur-fast) file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground hover:border-foreground/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-surface-2"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(inputClasses, className)}
      {...props}
    />
  )
}

export { Input, inputClasses }
