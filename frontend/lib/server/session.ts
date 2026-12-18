import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
interface Tokens { token: string; refresh_token: string; expires_in: number }
export const apiBase = () => process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
export function setSession(response: NextResponse, tokens: Tokens) {
 if (!tokens.token || !tokens.refresh_token || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 0) throw new Error("Invalid session");
 const options = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
 response.cookies.set("interndev_access", tokens.token, { ...options, maxAge: tokens.expires_in });
 response.cookies.set("interndev_refresh", tokens.refresh_token, options);
}
export function clearSession(response: NextResponse) {
 for (const name of ["interndev_access", "interndev_refresh"]) response.cookies.set(name, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}
export class SessionExpired extends Error {}
// Share an in-flight rotation when a page and its API request arrive together.
const rotations = new Map<string, Promise<Tokens | null>>();
async function rotate(refresh: string): Promise<Tokens | null> {
 const key = createHash("sha256").update(refresh).digest("hex");
 const existing = rotations.get(key); if (existing) return existing;
 const pending = (async () => {
  const response = await fetch(`${apiBase()}/auth/refresh`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: refresh }), cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (response.status === 401 || response.status === 400) return null;
  if (!response.ok) throw new Error("Authentication service unavailable");
  const tokens: Tokens = await response.json();
  if (!tokens.token || !tokens.refresh_token || !Number.isFinite(tokens.expires_in) || tokens.expires_in <= 0) throw new Error("Invalid session");
  return tokens;
 })();
 rotations.set(key, pending);
 // A short grace period also covers parallel requests already carrying the old cookie.
 void pending.finally(() => { const timer = setTimeout(() => rotations.delete(key), 3000); timer.unref(); }).catch(() => {});
 return pending;
}
export async function authenticatedFetch(request: NextRequest, path: string, init: RequestInit = {}) {
 const access = request.cookies.get("interndev_access")?.value;
 const refresh = request.cookies.get("interndev_refresh")?.value;
 const send = (token: string) => fetch(`${apiBase()}${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(10000) });
 let response = access ? await send(access) : null;
 let tokens: Tokens | null = null;
 if (!response || response.status === 401) {
  if (!refresh) throw new SessionExpired();
  tokens = await rotate(refresh);
  if (!tokens) throw new SessionExpired();
  response = await send(tokens.token);
 }
 if (response.status === 401) throw new SessionExpired();
 return { response, apply: (result: NextResponse) => { result.headers.set("Cache-Control", "no-store"); if (tokens) setSession(result, tokens); return result; } };
}
export function sessionError(error: unknown) {
 const response = NextResponse.json({ error: error instanceof SessionExpired ? "Your session has expired. Please log in." : "Service unavailable. Please try again." }, { status: error instanceof SessionExpired ? 401 : 503 });
 response.headers.set("Cache-Control", "no-store");
 if (error instanceof SessionExpired) clearSession(response);
 return response;
}
export function sameOrigin(request: NextRequest) {
 const origin = request.headers.get("origin");
 if (!origin) return true;
 try {
  const supplied = new URL(origin);
  if (!["http:", "https:"].includes(supplied.protocol) || supplied.origin !== origin) return false;
  // Pin the public origin behind a reverse proxy. For direct Docker access,
  // Host preserves the browser-facing address while nextUrl can use 0.0.0.0.
  const configured = process.env.APP_ORIGIN;
  const expected = configured
   ? new URL(configured).origin
   : new URL(`${request.nextUrl.protocol}//${request.headers.get("host") || request.nextUrl.host}`).origin;
  return origin === expected;
 } catch { return false; }
}
