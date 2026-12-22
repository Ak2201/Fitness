import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/**
 * Buttons ("Ember", spec 4.9).
 *
 * Variants: `default` (the one orange main action of a screen region, ink text), `tonal` (repeated / second-rank
 * positive actions), `secondary` (neutral), `outline` (the alternative next to a primary), `ghost` (toolbars, icon
 * buttons), `destructive` (delete entry points), `destructive-solid` (final confirm only), `link`.
 *
 * Sizes: `default` 44 px, `lg` 48 px (form submits), `xl` 56 px (the single hero action), `sm` 36 px (only inside a
 * row or bar that is at least 44 px tall), `xs` 28 px (table rows only), `icon` 44, `icon-lg` 48, `icon-sm` 36 px
 * visual with a 44 px hit area, `icon-xs` 28 px.
 *
 * `buttonVariants()` gives the same classes for a `<Link>`.
 */
const buttonCva = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent bg-clip-padding font-semibold whitespace-nowrap select-none transition-[color,background-color,border-color,transform,box-shadow] duration-(--dur-fast) active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[18px]",
  {
    variants: {
      variant: {
        default: "bg-brand text-brand-foreground hover:bg-[color-mix(in_oklch,var(--brand),black_8%)]",
        tonal: "bg-brand-soft text-brand-text hover:bg-[color-mix(in_oklch,var(--brand-soft),var(--brand)_12%)]",
        outline: "border-border-strong/50 bg-card text-foreground hover:bg-surface-2 aria-expanded:bg-surface-2",
        secondary: "bg-surface-2 text-foreground hover:bg-surface-3 aria-expanded:bg-surface-3",
        ghost: "text-foreground hover:bg-surface-2 aria-expanded:bg-surface-2",
        destructive: "bg-danger-soft text-danger-text hover:bg-[color-mix(in_oklch,var(--danger-soft),var(--destructive)_14%)]",
        "destructive-solid": "bg-destructive text-destructive-foreground hover:bg-[color-mix(in_oklch,var(--destructive),black_8%)]",
        link: "text-brand-text underline-offset-4 hover:underline",
      },
      size: {
        default: "h-11 px-4 text-[15px]",
        xs: "h-7 gap-1 rounded-md px-2 text-xs font-medium [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-9 gap-1.5 rounded-md px-3 text-sm font-medium [&_svg:not([class*='size-'])]:size-4",
        lg: "h-12 px-5 text-[15px]",
        xl: "h-14 rounded-xl px-6 text-base",
        icon: "size-11",
        "icon-xs": "size-7 rounded-md [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "relative size-9 rounded-md after:absolute after:-inset-1",
        "icon-lg": "size-12",
      },
    },
    compoundVariants: [
      // cva puts size classes after variant classes, so a link's "no box" has to be restated here.
      { variant: "link", class: "h-auto rounded-none px-0 active:scale-100" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

type ButtonVariantProps = VariantProps<typeof buttonCva>

/** Button classes for a `<Link>` (or any element). Conflicts are already merged, so a `className` you pass wins. */
function buttonVariants(props?: Parameters<typeof buttonCva>[0]): string {
  return cn(buttonCva(props))
}

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & ButtonVariantProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonCva({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
