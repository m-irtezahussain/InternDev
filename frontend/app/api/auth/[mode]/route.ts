import { NextRequest, NextResponse } from "next/server";
export async function POST(request: NextRequest, context: { params: Promise<{ mode: string }> }) {
 const { mode } = await context.params;
 if (mode !== "login" && mode !== "signup") return NextResponse.json({ error: "Not found" }, { status: 404 });
 let fields: { name?: unknown; email?: unknown; password?: unknown };
 try { fields = await request.json(); } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
 if (!fields || typeof fields.email !== "string" || typeof fields.password !== "string" || fields.email.length > 254 || fields.password.length > 180 || (mode === "signup" && (typeof fields.name !== "string" || !fields.name.trim() || fields.name.trim().length > 50 || fields.password.length < 8))) return NextResponse.json({ error: "Invalid fields" }, { status: 400 });
 try {
  const base = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const upstream = await fetch(`${base}/auth/${mode === "signup" ? "register" : "login"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fields.email.trim().toLowerCase(), password: fields.password, ...(mode === "signup" ? { name: (fields.name as string).trim() } : {}) }), signal: AbortSignal.timeout(10000), cache: "no-store" });
  if (!upstream.ok) return NextResponse.json({ error: "Authentication failed" }, { status: mode === "login" && upstream.status === 400 ? 401 : upstream.status >= 500 ? 502 : 400 });
  const result = NextResponse.json({ success: true });
  result.headers.set("Cache-Control", "no-store");
  if (mode === "login") {
   const tokens: { token: string; refresh_token: string; expires_in: number } = await upstream.json();
   if (typeof tokens.token !== "string" || typeof tokens.refresh_token !== "string" || !Number.isFinite(tokens.expires_in)) throw new Error("Invalid response");
   const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
   result.cookies.set("interndev_access", tokens.token, { ...options, maxAge: tokens.expires_in });
   result.cookies.set("interndev_refresh", tokens.refresh_token, options);
  }
  return result;
 } catch { return NextResponse.json({ error: "Service unavailable" }, { status: 502 }); }
}
