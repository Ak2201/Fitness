import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { requireUser } from "@/lib/auth/session";
import { pageGrid } from "../styles";
import { ApiGuide } from "./ApiGuide";
import { ShortcutGuides } from "./ShortcutGuides";
import { TokenManager } from "./TokenManager";

export const metadata: Metadata = { title: "Shortcuts" };

export default function ShortcutsPage() {
  return (
    <div className={pageGrid}>
      <PageHeader
        title="iPhone Shortcuts"
        description="Log your weight or a quick meal with Siri, and sync your Apple Watch and Health data automatically."
        back={{ href: "/more", label: "More" }}
      />
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <ShortcutsContent />
      </Suspense>
    </div>
  );
}

async function ShortcutsContent() {
  const { supabase } = await requireUser();
  const [{ data: tokens }, h] = await Promise.all([
    supabase.from("access_tokens").select("id, name, prefix, created_at, last_used_at, can_read").order("created_at", { ascending: false }),
    headers(),
  ]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return (
    <>
      <TokenManager tokens={tokens ?? []} />
      <ShortcutGuides baseUrl={`${proto}://${host}`} />
      {/* Read API (Phase 16) */}
      <ApiGuide baseUrl={`${proto}://${host}`} />
    </>
  );
}
