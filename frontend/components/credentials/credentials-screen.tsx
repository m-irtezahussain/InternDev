"use client";
import { useState } from "react";
import { KeyRound, Plus } from "lucide-react";
import Link from "@/components/shared/loading-link";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent } from "@/components/ui/empty";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { Frame, FrameHeader, FrameTitle, FramePanel, FrameFooter } from "@/components/reui/frame";
import { Alert, AlertDescription } from "@/components/reui/alert";
import { LoadingRegion, PendingContent } from "@/components/shared/loading-state";
import { useCredentials } from "@/hooks/use-credentials";
import { removeCredential, type Credential } from "@/lib/credentials";
import { CredentialEditor } from "./credential-editor";
import { CredentialRow } from "./credential-row";

export function CredentialsScreen({project,free=false}:{project?:number;free?:boolean}){
 const {credentials,loading,error,offset,setOffset,reload,handleError}=useCredentials(project,free);
 const [editor,setEditor]=useState<Credential|"new"|null>(null),[deleting,setDeleting]=useState<Credential|null>(null),[pending,setPending]=useState(false),[mutationError,setMutationError]=useState("");
 async function remove(){
  if(!deleting||pending)return;setPending(true);setMutationError("");
  try{await removeCredential(deleting.id);setDeleting(null);if(credentials.length===1&&offset>0)setOffset(offset-20);else reload();}
  catch(error){setMutationError(handleError(error));}finally{setPending(false);}
 }
 return <>
  <div className="flex flex-wrap items-center justify-between gap-4"><div className="flex flex-col gap-0.5"><h1 className="text-2xl font-semibold tracking-tight">Credentials</h1><p className="text-sm text-muted-foreground">Passwords, tokens and keys, encrypted in your browser.</p></div><Button type="button" size="sm" onClick={()=>setEditor("new")}><Plus aria-hidden="true"/>Add credential</Button></div>
  <nav className="flex flex-wrap items-center gap-2" aria-label="Credential scope"><Button asChild size="sm" variant={!project&&!free?"secondary":"ghost"}><Link href="/credentials" aria-current={!project&&!free?"page":undefined}>All credentials</Link></Button><Button asChild size="sm" variant={free?"secondary":"ghost"}><Link href="/credentials?free=true" aria-current={free?"page":undefined}>Personal</Link></Button>{project&&<Button asChild size="sm" variant="secondary"><Link href={`/credentials?project_id=${project}`} aria-current="page">Project credentials</Link></Button>}<Button asChild size="sm" variant="ghost"><Link href="/projects">Projects</Link></Button></nav>
  <Frame spacing="sm"><FrameHeader><FrameTitle>{project?"Project credentials":free?"Personal credentials":"Your credentials"}</FrameTitle></FrameHeader><FramePanel>
   {loading?<LoadingRegion label="Loading credentials"/>:error?<div className="flex flex-col gap-4"><Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert><Button type="button" size="sm" variant="outline" onClick={reload}>Retry</Button></div>:credentials.length===0?<Empty><EmptyHeader><KeyRound aria-hidden="true"/><EmptyTitle>{offset?"No more credentials":"Keep your credentials together"}</EmptyTitle><EmptyDescription>{offset?"Return to the previous page to see your credentials.":"Add a personal credential or link it to a project."}</EmptyDescription></EmptyHeader><EmptyContent><Button type="button" size="sm" onClick={()=>offset?setOffset(offset-20):setEditor("new")}>{offset?"Previous page":"Add credential"}</Button></EmptyContent></Empty>:<ul className="flex flex-col gap-4" aria-label="Credentials">{credentials.map(credential=><CredentialRow key={`${credential.id}:${credential.revision}`} credential={credential} handleError={handleError} onEdit={()=>setEditor(credential)} onDelete={()=>{setMutationError("");setDeleting(credential);}}/>)}</ul>}
  </FramePanel><FrameFooter><div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs tabular-nums text-muted-foreground">Page {offset/20+1}</span><div className="flex items-center gap-2"><Button type="button" size="sm" variant="outline" disabled={loading||offset===0} onClick={()=>setOffset(offset-20)}>Previous</Button><Button type="button" size="sm" variant="outline" disabled={loading||!!error||credentials.length<20} onClick={()=>setOffset(offset+20)}>Next</Button></div></div></FrameFooter></Frame>
  <Dialog open={editor!==null} onOpenChange={open=>{if(!open&&!pending)setEditor(null);}}><DialogContent className="sm:max-w-2xl" showCloseButton={!pending} onEscapeKeyDown={event=>{if(pending)event.preventDefault();}} onInteractOutside={event=>{if(pending)event.preventDefault();}}><div className="flex max-h-[calc(100dvh-4rem)] min-h-0 flex-col gap-4"><DialogHeader><DialogTitle>{editor==="new"?"Add credential":"Edit credential"}</DialogTitle><DialogDescription>Save account details, passwords and tokens in your encrypted vault.</DialogDescription></DialogHeader>{editor!==null&&<CredentialEditor key={editor==="new"?"new":editor.id} credential={editor} project={project} handleError={handleError} onPending={setPending} onCancel={()=>setEditor(null)} onSaved={()=>{setEditor(null);if(offset)setOffset(0);else reload();}}/>}</div></DialogContent></Dialog>
  <AlertDialog open={deleting!==null} onOpenChange={open=>{if(!open&&!pending)setDeleting(null);}}><AlertDialogContent onEscapeKeyDown={event=>{if(pending)event.preventDefault();}}><AlertDialogHeader><AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle><AlertDialogDescription>This permanently deletes the credential. This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>{mutationError&&<Alert variant="destructive"><AlertDescription>{mutationError}</AlertDescription></Alert>}<AlertDialogFooter><AlertDialogCancel type="button" disabled={pending}>Cancel</AlertDialogCancel><AlertDialogAction type="button" variant="destructive" disabled={pending} onClick={event=>{event.preventDefault();void remove();}}>{pending?<PendingContent label="Deleting credential…"/>:"Delete credential"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </>;
}
