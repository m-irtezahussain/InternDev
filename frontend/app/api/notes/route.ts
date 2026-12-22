import { NextRequest } from "next/server";
import { noteProxy } from "@/lib/server/notes";
export const GET=(request:NextRequest)=>noteProxy(request);
export const POST=(request:NextRequest)=>noteProxy(request);
