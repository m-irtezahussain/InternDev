import { NextRequest, NextResponse } from "next/server";
import { authenticatedFetch, sameOrigin, sessionError } from "./session";
export async function projectProxy(request: NextRequest, id?: string) {
 if (request.method !== "GET" && !sameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
 if (id !== undefined && !/^[1-9]\d*$/.test(id)) return NextResponse.json({ error: "Invalid project" }, { status: 400 });
 let payload: { name?: string; description?: string | null } | undefined;
 if (request.method === "POST" || request.method === "PATCH") {
  try {
   const data = await request.json();
   if (!data || typeof data.name !== "string" || !data.name.trim() || data.name.trim().length > 100 || (data.description !== undefined && data.description !== null && (typeof data.description !== "string" || data.description.length > 2000))) throw new Error();
   payload = { name: data.name.trim(), description: data.description || null };
  } catch { return NextResponse.json({ error: "Enter a project name (up to 100 characters) and description (up to 2,000)." }, { status: 400 }); }
 }
 const offset = Number(request.nextUrl.searchParams.get("offset") || 0);
 if (!Number.isSafeInteger(offset) || offset < 0) return NextResponse.json({ error: "Invalid page" }, { status: 400 });
 const path = request.method === "GET" ? `/projects/projects?limit=20&offset=${offset}` : request.method === "DELETE" ? `/projects/delete/${id}` : id ? `/projects/update/${id}` : "/projects/create";
 try {
  const { response, apply } = await authenticatedFetch(request, path, { method: request.method === "GET" ? "GET" : "POST", ...(payload ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) } : {}) });
  if (!response.ok) return apply(NextResponse.json({ error: response.status === 404 ? "Project not found." : "We couldn’t save your changes. Please try again." }, { status: response.status >= 500 ? 502 : response.status }));
  return apply(response.status === 204 ? new NextResponse(null, { status: 204 }) : NextResponse.json(await response.json(), { status: response.status }));
 } catch (error) { return sessionError(error); }
}
