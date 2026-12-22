import { NextRequest } from "next/server";
import { noteProxy } from "@/lib/server/notes";
type Context={params:Promise<{id:string}>};
export const PATCH=async(request:NextRequest,context:Context)=>noteProxy(request,(await context.params).id);
export const DELETE=async(request:NextRequest,context:Context)=>noteProxy(request,(await context.params).id);
export const GET=async(request:NextRequest,context:Context)=>noteProxy(request,(await context.params).id);
