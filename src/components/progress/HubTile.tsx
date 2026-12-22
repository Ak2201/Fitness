import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { IconTile, type IconTileTone } from "@/components/ui/icon-tile";

/** One tile of the Progress hub: icon tile, chevron, title and an optional caption. The whole tile is the link. */
export function HubTile({ href, icon, tone = "neutral", title, subtitle }: { href: string; icon: ReactNode; tone?: IconTileTone; title: ReactNode; subtitle?: ReactNode }) {
  return (
    <Link
      href={href}
      className="grid min-w-0 content-start gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card transition-[background-color,transform] duration-(--dur-fast) hover:bg-surface-2 active:scale-[0.98]"
    >
      <span className="flex items-center justify-between gap-2">
        <IconTile tone={tone}>{icon}</IconTile>
        <ChevronRight className="size-4 shrink-0 text-subtle" aria-hidden />
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className="block text-[15px] leading-5 font-medium">{title}</span>
        {subtitle && <span className="block text-[13px] leading-[18px] text-muted-foreground">{subtitle}</span>}
      </span>
    </Link>
  );
}
