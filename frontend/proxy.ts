import { NextRequest,NextResponse } from "next/server";
import { authenticatedFetch,clearSession,SessionExpired } from "@/lib/server/session";
export async function proxy(request:NextRequest){
 const nonce=Buffer.from(crypto.randomUUID()).toString("base64");
 const dev=process.env.NODE_ENV!=="production";
 const policy=["default-src 'self'",`script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${dev?" 'unsafe-eval'":""}`,"style-src 'self' 'unsafe-inline'",`connect-src 'self'${dev?" ws: wss:":""}`,"img-src 'self' data: blob:","font-src 'self'","worker-src 'self' blob:","object-src 'none'","base-uri 'none'","form-action 'self'","frame-ancestors 'none'"].join("; ");
 const headers=new Headers(request.headers);headers.set("x-nonce",nonce);headers.set("Content-Security-Policy",policy);
 const next=()=>NextResponse.next({request:{headers}});
 let result:NextResponse;
 if(/^\/(projects|notes|credentials)(\/|$)/.test(request.nextUrl.pathname)){
  try{const {response,apply}=await authenticatedFetch(request,"/auth/me");result=response.ok?apply(next()):new NextResponse("Workspace unavailable. Reload to retry.",{status:503});}
  catch(error){if(error instanceof SessionExpired){result=NextResponse.redirect(new URL("/login",request.url));clearSession(result);}else result=new NextResponse("Workspace unavailable. Reload to retry.",{status:503});}
 }else result=next();
 result.headers.set("Content-Security-Policy",policy);result.headers.set("X-Content-Type-Options","nosniff");result.headers.set("Referrer-Policy","same-origin");result.headers.set("Cache-Control","no-store");return result;
}
export const config={matcher:["/((?!api|_next/static|_next/image|favicon.ico).*)"]};
