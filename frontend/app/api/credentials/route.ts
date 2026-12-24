import { NextRequest } from "next/server";
import { credentialProxy } from "@/lib/server/credentials";
export const GET=(request:NextRequest)=>credentialProxy(request);
export const POST=(request:NextRequest)=>credentialProxy(request);
