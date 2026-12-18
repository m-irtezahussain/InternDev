import { NextRequest } from "next/server";
import { projectProxy } from "@/lib/server/projects";
export const GET = (request: NextRequest) => projectProxy(request);
export const POST = (request: NextRequest) => projectProxy(request);
