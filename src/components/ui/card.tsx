import * as React from "react"
import { cn } from "cn"

type CardVariant = "default" | "hero" | "inset" | "outline" | "tint"
type CardTone = "brand" | "success" | "warning" | "danger" | "info"

const CARD_VARIANTS: Record<CardVariant, string> = {
  // Default and outline keep the shadcn structure: vertical padding here, horizontal padding from CardHeader/CardContent.
  default: "rounded-2xl border border-border/70 bg-card py-(--card-spacing) shadow-card",
  outline: "rounded-2xl border border-dashed border-border-strong/50 bg-transparent py-(--card-spacing) shadow-none",
  // Hero, inset and tint are padded on all sides and take their content directly (no CardContent needed).
  hero: "rounded-3xl border border-border/70 bg-card p-5 shadow-raised",
  inset: "rounded-xl border-0 bg-surface-2 p-(--card-spacing) shadow-none",
  tint: "rounded-xl border-0 p-(--card-spacing) shadow-none",
}

const CARD_TONES: Record<CardTone, string> = {
  brand: "bg-brand-soft",
  success: "bg-success-soft",
  warning: "bg-warning-soft",
  danger: "bg-danger-soft",
  info: "bg-info-soft",
}

/**
 * Card levels (spec 4.2).
 * - `default`: any grouped content (use CardHeader / CardContent inside for the side padding).
 * - `variant="hero"`: the one hero block of a screen (24 px radius, raised, 20 px padding all round).
 * - `variant="inset"`: a block inside a card (stat tiles, form groups); never nest a default card in a default card.
 * - `variant="outline"`: de-emphasised or empty (dashed).
 * - `variant="tint"` + `tone` (`brand` | `success` | `warning` | `danger` | `info`): banners.
 * Hero, inset and tint pad themselves; put content straight inside them.
 */
function Card({
  className,
  size = "default",
  variant = "default",
  tone = "brand",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "sm"; variant?: CardVariant; tone?: CardTone }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      data-variant={variant}
      className={cn(
        "group/card flex flex-col gap-(--card-spacing) overflow-hidden text-sm text-card-foreground [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-2xl *:[img:last-child]:rounded-b-2xl",
        CARD_VARIANTS[variant],
        variant === "tint" && CARD_TONES[tone],
        className
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-2xl px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn("font-sans text-[15px] leading-5 font-semibold group-data-[size=sm]/card:text-sm", className)}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-(--card-spacing)", className)}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center rounded-b-2xl border-t border-border/70 bg-transparent p-(--card-spacing)",
        className
      )}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
