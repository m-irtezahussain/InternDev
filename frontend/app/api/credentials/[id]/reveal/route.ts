import { NextRequest } from "next/server";
import { credentialProxy } from "@/lib/server/credentials";
export const POST=async(request:NextRequest,context:{params:Promise<{id:string}>})=>credentialProxy(request,(await context.params).id,true);
