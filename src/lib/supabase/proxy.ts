import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { isAuthPage, isProtectedPath } from "@/lib/auth/paths";
import { supabaseEnv } from "./env";

/**
 * Refreshes the Supabase session cookie on every request and applies route guards:
 * signed-out users are sent to /login from protected pages; signed-in users skip auth pages.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = supabaseEnv();

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [h, v] of Object.entries(headers ?? {})) response.headers.set(h, v);
      },
    },
  });

  // Do not put code between createServerClient and getClaims: it validates/refreshes the session.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  const redirectTo = (path: string, params?: Record<string, string>) => {
    const target = request.nextUrl.clone();
    target.pathname = path;
    target.search = params ? `?${new URLSearchParams(params)}` : "";
    const redirect = NextResponse.redirect(target);
    // carry over any refreshed auth cookies
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  };

  if (!signedIn && isProtectedPath(pathname)) {
    return redirectTo("/login", { next: pathname + search });
  }
  if (signedIn && isAuthPage(pathname)) {
    return redirectTo("/dashboard");
  }
  return response;
}
