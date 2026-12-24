import { NextRequest } from "next/server";
import { credentialProxy } from "@/lib/server/credentials";
type Context={params:Promise<{id:string}>};
export const GET=async(request:NextRequest,context:Context)=>credentialProxy(request,(await context.params).id);
export const PATCH=async(request:NextRequest,context:Context)=>credentialProxy(request,(await context.params).id);
export const DELETE=async(request:NextRequest,context:Context)=>credentialProxy(request,(await context.params).id);
