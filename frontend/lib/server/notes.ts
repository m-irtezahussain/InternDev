import { NextRequest } from "next/server";
import { itemProxy } from "./encrypted-items";
export const noteProxy=(request:NextRequest,id?:string)=>itemProxy(request,"notes",id);
