import { NextRequest } from "next/server";
import { itemProxy } from "./encrypted-items";
export const projectProxy=(request:NextRequest,id?:string)=>itemProxy(request,"projects",id);
