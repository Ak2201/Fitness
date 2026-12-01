import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Everything except static assets, image optimisation, the service worker and vendored files
    "/((?!_next/static|_next/image|favicon.ico|sw.js|offline.html|vendor/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|wasm|webmanifest)$).*)",
  ],
};
