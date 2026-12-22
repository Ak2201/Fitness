import { Badge } from "@/components/ui/badge";
import { SOURCE_LABELS } from "@/lib/food/urls";

const VARIANTS: Record<string, "secondary" | "brand" | "success" | "outline"> = {
  usda: "secondary",
  off: "outline",
  custom: "outline",
  quick_add: "secondary",
  recipe: "success",
  builtin: "brand",
};

/** Every food shows where its numbers came from. */
export function SourceBadge({ source, className }: { source: string; className?: string }) {
  return (
    <Badge variant={VARIANTS[source] ?? "secondary"} className={className}>
      {SOURCE_LABELS[source as keyof typeof SOURCE_LABELS] ?? source}
    </Badge>
  );
}
