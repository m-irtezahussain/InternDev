import { NextRequest } from "next/server";
import { projectProxy } from "@/lib/server/projects";
type Context = { params: Promise<{ id: string }> };
export const PATCH = async (request: NextRequest, context: Context) => projectProxy(request, (await context.params).id);
export const DELETE = async (request: NextRequest, context: Context) => projectProxy(request, (await context.params).id);
