import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth/session";
import { buildExportZip } from "@/lib/export/csv";
import { EXPORT_TABLES, fetchAllRows } from "@/lib/export/tables.server";
import { createRateLimiter } from "@/lib/food/rateLimit";
import { logFailure } from "@/lib/log";

const limit = createRateLimiter({ limit: 3, windowMs: 10 * 60_000 });

/** "Download my data": a ZIP of CSVs with everything stored for the signed-in user. */
export async function GET() {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const rl = limit(user.userId);
  if (!rl.ok) return NextResponse.json({ error: "You just downloaded your data. Try again in a few minutes." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } });

  try {
    const tables = [];
    for (const spec of EXPORT_TABLES) tables.push({ name: spec.table, rows: await fetchAllRows(user.supabase, spec) });
    const date = new Date().toISOString().slice(0, 10);
    const zip = buildExportZip(tables, date);
    return new NextResponse(zip as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="fitplan-data-${date}.zip"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    logFailure("export", "build", e);
    return NextResponse.json({ error: "Couldn't build the export. Please try again." }, { status: 500 });
  }
}
