"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/reui/alert";
import { PendingContent } from "@/components/shared/loading-state";
import { markCredentialRevealed, type Credential } from "@/lib/credentials";
import { activeVault } from "@/lib/vault/memory";

export function CredentialRow({credential,onEdit,onDelete,handleError}:{credential:Credential;onEdit:()=>void;onDelete:()=>void;handleError:(error:unknown)=>string}){
 const [revealed,setRevealed]=useState(false),[pending,setPending]=useState<"reveal"|"copy"|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const epoch=useRef({version:0}),busy=useRef(false);
 useEffect(()=>{
  const lifecycle=epoch.current;
  const hide=()=>{lifecycle.version++;setRevealed(false);setNotice("");};
  const visibility=()=>{if(document.visibilityState!=="visible")hide();};
  window.addEventListener("blur",hide);document.addEventListener("visibilitychange",visibility);
  return()=>{lifecycle.version++;window.removeEventListener("blur",hide);document.removeEventListener("visibilitychange",visibility);};
 },[]);
 useEffect(()=>{if(!revealed)return;const timer=setTimeout(()=>setRevealed(false),30000);return()=>clearTimeout(timer);},[revealed]);
 async function expose(action:"reveal"|"copy"){
  if(busy.current)return;busy.current=true;const operation=epoch.current.version;setPending(action);setError("");setNotice("");
  try{
   // Only an explicit user action may reveal or copy a secret.
   if(action==="copy"){
    if(!navigator.clipboard?.writeText)throw new Error("Clipboard unavailable. Use HTTPS or localhost, then retry.");
    await markCredentialRevealed(credential.id);
    if(epoch.current.version!==operation||activeVault().owner!==credential.user_id)return;
    await navigator.clipboard.writeText(credential.secret);
    if(epoch.current.version===operation)setNotice("Secret copied. Your clipboard may retain it.");
   }else{
    await markCredentialRevealed(credential.id);
    if(epoch.current.version===operation&&activeVault().owner===credential.user_id)setRevealed(true);
   }
  }catch(error){if(epoch.current.version===operation)setError(handleError(error));}
  finally{busy.current=false;setPending(null);}
 }
 return <li className="flex min-w-0 flex-col gap-3 border-b pb-4 last:border-0 last:pb-0">
  <div className="flex flex-wrap items-start justify-between gap-4">
   <div className="flex min-w-0 flex-1 flex-col gap-2"><h2 className="break-words text-sm font-semibold">{credential.name}</h2>{credential.platform&&<p className="break-words text-sm text-muted-foreground">{credential.platform}</p>}<p className="break-words text-sm text-muted-foreground">{credential.username||"No username"}</p>{credential.url&&<p className="break-all text-sm text-muted-foreground">{credential.url}</p>}<p className="text-xs text-muted-foreground">{credential.project_id?"Project credential":"Personal credential"}</p></div>
   <div className="flex flex-wrap items-center gap-1"><Button type="button" size="icon-sm" variant="ghost" aria-label={`Edit ${credential.name}`} disabled={pending!==null} onClick={()=>{setRevealed(false);onEdit();}}><Pencil aria-hidden="true"/></Button><Button type="button" size="icon-sm" variant="ghost" aria-label={`Delete ${credential.name}`} disabled={pending!==null} onClick={()=>{setRevealed(false);onDelete();}}><Trash2 aria-hidden="true"/></Button></div>
  </div>
  <div className="flex flex-wrap items-center gap-2"><span className="min-w-0 break-all font-mono text-sm" aria-label={revealed?"Revealed secret":"Secret hidden"}>{revealed?credential.secret:"••••••••••••"}</span><Button type="button" size="sm" variant="outline" disabled={pending!==null} onClick={()=>revealed?setRevealed(false):void expose("reveal")}>{pending==="reveal"?<PendingContent label="Revealing…"/>:revealed?<><EyeOff aria-hidden="true"/>Hide</>:<><Eye aria-hidden="true"/>Reveal</>}</Button><Button type="button" size="sm" variant="ghost" disabled={pending!==null} onClick={()=>void expose("copy")}>{pending==="copy"?<PendingContent label="Copying…"/>:<><Copy aria-hidden="true"/>Copy secret</>}</Button></div>
  {credential.notes&&<p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{credential.notes}</p>}
  {notice&&<p role="status" className="text-xs text-muted-foreground">{notice}</p>}
  {error&&<div className="flex flex-col gap-2"><Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert><p className="text-xs text-muted-foreground">Use Reveal or Copy secret to retry.</p></div>}
 </li>;
}
