import { NextRequest, NextResponse } from "next/server";
import { authenticatedFetch, clearSession, SessionExpired } from "@/lib/server/session";
export async function proxy(request: NextRequest) {
 try {
  const { response, apply } = await authenticatedFetch(request, "/auth/me");
  if (!response.ok) return new NextResponse("Your workspace is temporarily unavailable. Please reload to retry.", { status: 503 });
  return apply(NextResponse.next());
 } catch (error) {
  if (!(error instanceof SessionExpired)) return new NextResponse("Your workspace is temporarily unavailable. Please reload to retry.", { status: 503 });
  const response = NextResponse.redirect(new URL("/login", request.url)); clearSession(response); return response;
 }
}
export const config = { matcher: ["/projects/:path*", "/notes/:path*"] };
