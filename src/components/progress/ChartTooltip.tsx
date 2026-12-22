/** Shared tooltip shell: text in text colours; a small swatch carries series identity. */
export function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: string; color?: string; dashed?: boolean }[] }) {
  return (
    <div className="rounded-xl border border-border/70 bg-popover px-3 py-2 text-[13px] leading-[18px] text-popover-foreground shadow-raised">
      <p className="mb-1 font-medium">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2">
          {r.color && (
            <span
              aria-hidden
              className="inline-block h-0.5 w-3"
              style={{ borderTop: `2px ${r.dashed ? "dashed" : "solid"} ${r.color}` }}
            />
          )}
          <span className="text-muted-foreground">{r.label}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

export const shortDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
