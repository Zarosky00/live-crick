import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import type { Database } from "@/types/database";

/**
 * Refreshes the Supabase auth session on every matched request and forwards
 * the updated cookies to both the request (for Server Components) and the
 * response (for the browser). Called from `src/proxy.ts`.
 */
export async function updateSession(request: NextRequest, response?: NextResponse) {
  let supabaseResponse = response ?? NextResponse.next({ request });

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return supabaseResponse;

  const supabase = createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        if (!response) supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
        Object.entries(headers ?? {}).forEach(([key, value]) => supabaseResponse.headers.set(key, value));
      },
    },
  });

  // Do not run code between createServerClient and getUser(): getUser()
  // revalidates the token with Supabase Auth and triggers the refresh.
  await supabase.auth.getUser();

  return supabaseResponse;
}
