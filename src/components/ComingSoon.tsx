import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";

interface Props {
  icon: LucideIcon;
  title: string;
  phase: number;
  description: string;
  bullets?: string[];
}

/** Placeholder for features delivered in later phases, describing what will appear here. */
export function ComingSoon({ icon: Icon, title, phase, description, bullets }: Props) {
  return (
    <Card variant="outline">
      <CardContent className="flex gap-4">
        <IconTile size="lg">
          <Icon />
        </IconTile>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] leading-5 font-semibold">{title}</h3>
            <Badge variant="secondary">Phase {phase}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          {bullets && (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
              {bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
