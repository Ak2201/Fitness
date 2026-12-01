import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { ShortcutGuides } from "./ShortcutGuides";
import { TokenManager } from "./TokenManager";

export const metadata: Metadata = { title: "Shortcuts" };

export default function ShortcutsPage() {
  return (
    <div className="grid gap-5">
      <Link href="/more" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> More
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">iPhone Shortcuts</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Log your weight or a quick meal with Siri, and sync Apple Health every night, without opening the app.
        </p>
      </div>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <ShortcutsContent />
      </Suspense>
    </div>
  );
}

async function ShortcutsContent() {
  const { supabase } = await requireUser();
  const [{ data: tokens }, h] = await Promise.all([
    supabase.from("access_tokens").select("id, name, prefix, created_at, last_used_at").order("created_at", { ascending: false }),
    headers(),
  ]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return (
    <>
      <TokenManager tokens={tokens ?? []} />
      <ShortcutGuides baseUrl={`${proto}://${host}`} />
    </>
  );
}
