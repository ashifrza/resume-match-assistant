import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/update-session";

export async function proxy(request: NextRequest) {
  // Supabase may return PKCE codes to Site URL when a more specific
  // redirect is missing. Only forward the code, never a user-supplied URL.
  const code = request.nextUrl.searchParams.get("code");
  if (request.method === "GET" && request.nextUrl.pathname === "/" && code &&
      request.cookies.getAll().some(cookie => cookie.name.endsWith("-code-verifier"))) {
    const callback = new URL("/auth/confirm", request.url);
    callback.searchParams.set("code", code);
    return NextResponse.redirect(callback, { status: 307, headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    } });
  }
  return updateSession(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
