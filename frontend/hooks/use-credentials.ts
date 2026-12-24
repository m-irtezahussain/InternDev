"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthenticationRequired } from "@/lib/api";
import { listCredentials, type Credential } from "@/lib/credentials";
export function useCredentials(project?:number,free=false){
 const router=useRouter();
 const [credentials,setCredentials]=useState<Credential[]>([]);
 const [loading,setLoading]=useState(true),[error,setError]=useState("");
 const [offset,updateOffset]=useState(0),[version,setVersion]=useState(0);
 const handleError=useCallback((error:unknown)=>{
  if(error instanceof AuthenticationRequired){router.replace("/login");router.refresh();return "Your session has expired.";}
  return error instanceof Error?error.message:"Something went wrong. Please retry.";
 },[router]);
 const reload=useCallback(()=>{setLoading(true);setError("");setVersion(v=>v+1);},[]);
 const setOffset=(value:number)=>{setLoading(true);setError("");updateOffset(value);};
 useEffect(()=>{
  let active=true;
  void listCredentials(offset,project,free).then(data=>{if(active)setCredentials(data);}).catch(error=>{if(active)setError(handleError(error));}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[offset,version,project,free,handleError]);
 return {credentials,loading,error,offset,setOffset,reload,handleError};
}
