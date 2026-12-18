import { NextRequest, NextResponse } from "next/server";
import { apiBase, clearSession, sameOrigin } from "@/lib/server/session";
export async function POST(request: NextRequest) {
 if (!sameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
 const refresh = request.cookies.get("interndev_refresh")?.value;
 if (refresh) {
  try {
   const response = await fetch(`${apiBase()}/auth/logout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: refresh }), signal: AbortSignal.timeout(10000) });
   if (!response.ok) throw new Error();
  } catch { return NextResponse.json({ error: "Couldn’t log out. Please retry." }, { status: 503 }); }
 }
 const response = NextResponse.json({ success: true }); clearSession(response); return response;
}
