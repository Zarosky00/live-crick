import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const GEO_BLOCK_ENABLED = process.env.ENABLE_GEO_BLOCK === "true";
const BLOCKED_COUNTRIES = new Set(
  (process.env.GEO_BLOCKED_COUNTRIES ?? "")
    .split(",")
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean),
);
const USE_MOCK_DATA = process.env.NEXT_PUBLIC_USE_MOCK_DATA !== "false";

export async function proxy(request: NextRequest) {
  if (GEO_BLOCK_ENABLED && request.nextUrl.pathname !== "/geo-blocked") {
    // Vercel sets x-vercel-ip-country at the edge; other hosts can forward an equivalent header.
    const country = request.headers.get("x-vercel-ip-country")?.toUpperCase();
    if (country && BLOCKED_COUNTRIES.has(country)) {
      return NextResponse.rewrite(new URL("/geo-blocked", request.url));
    }
  }

  if (USE_MOCK_DATA) return NextResponse.next({ request });
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
