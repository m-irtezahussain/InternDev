"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/reui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { PendingContent } from "@/components/shared/loading-state";
import { listProjects, type Project } from "@/lib/projects";
import { saveCredential, type Credential } from "@/lib/credentials";
import { PlatformSelect } from "./platform-select";

export function CredentialEditor({credential,project,onSaved,onCancel,onPending,handleError}:{credential:Credential|"new";project?:number;onSaved:()=>void;onCancel:()=>void;onPending:(pending:boolean)=>void;handleError:(error:unknown)=>string}){
 const existing=credential==="new"?null:credential;
 const [identity]=useState(()=>existing?.crypto_id||crypto.randomUUID());
 const [platform,setPlatform]=useState(existing?.platform??"");
 const [projectId,setProjectId]=useState(String(existing?.project_id??project??"personal"));
 const [projects,setProjects]=useState<Project[]>([]),[projectLoading,setProjectLoading]=useState(true),[projectError,setProjectError]=useState("");
 const [attempt,setAttempt]=useState(0),[pending,setPending]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  let active=true;
  async function load(){
   setProjectLoading(true);setProjectError("");
   try{const values:Project[]=[];for(let offset=0;active;offset+=20){const page=await listProjects(offset);values.push(...page);if(page.length<20)break;}if(active)setProjects(values);}
   catch(error){if(active)setProjectError(handleError(error));}
   finally{if(active)setProjectLoading(false);}
  }
  void load();return()=>{active=false;};
 },[attempt,handleError]);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(pending)return;
  const data=new FormData(event.currentTarget);setPending(true);onPending(true);setError("");
  try{
   await saveCredential({platform,name:String(data.get("name")),username:String(data.get("username")),secret:String(data.get("secret")),url:String(data.get("url")),notes:String(data.get("notes")),crypto_id:identity,project_id:projectId==="personal"?null:Number(projectId)},existing?.id);
   onSaved();
  }catch(error){setError(handleError(error));}finally{setPending(false);onPending(false);}
 }
 return <form onSubmit={submit} className="flex min-h-0 flex-col gap-4" aria-busy={pending} autoComplete="off">
  <div className="flex min-h-0 flex-col gap-6 overflow-y-auto">
   <fieldset className="flex min-w-0 flex-col gap-4" disabled={pending}>
    <legend className="mb-3 text-sm font-semibold">Credential details</legend>
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
     <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="credential-name">Name</Label><Input id="credential-name" name="name" required maxLength={200} defaultValue={existing?.name} placeholder="Production API key"/></div>
     <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="credential-platform">Platform</Label><PlatformSelect value={platform} onValueChange={setPlatform} disabled={pending}/></div>
    </div>
   </fieldset>
   <fieldset className="flex min-w-0 flex-col gap-4" disabled={pending}>
    <legend className="mb-3 text-sm font-semibold">Login details</legend>
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
     <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="credential-username">Username or email</Label><Input id="credential-username" name="username" maxLength={1000} defaultValue={existing?.username} placeholder="Username or account email" autoCapitalize="none" spellCheck={false}/></div>
     <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="credential-secret">Password or secret</Label><Input id="credential-secret" name="secret" type="password" autoComplete="new-password" required maxLength={16000} defaultValue={existing?.secret} placeholder="Enter your password or token" spellCheck={false}/></div>
    </div>
   </fieldset>
   <fieldset className="flex min-w-0 flex-col gap-4" disabled={pending}>
    <legend className="mb-3 text-sm font-semibold">Organization</legend>
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
     <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="credential-project">Project</Label>
      {projectLoading?<div role="status" aria-label="Loading projects"><Skeleton className="h-8 w-full"/></div>:projectError?<div className="flex flex-col gap-2"><Alert variant="destructive"><AlertDescription>{projectError}</AlertDescription></Alert><Button type="button" size="sm" variant="outline" onClick={()=>setAttempt(v=>v+1)}>Retry projects</Button></div>:<Select value={projectId} onValueChange={setProjectId} disabled={pending}><SelectTrigger id="credential-project" className="w-full min-w-0"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="personal">Personal (no project)</SelectItem>{projectId!=="personal"&&!projects.some(p=>String(p.id)===projectId)&&<SelectItem value={projectId}>Current project</SelectItem>}{projects.map(p=><SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>)}</SelectContent></Select>}
      {!projectLoading&&!projectError&&projects.length===0&&<p className="text-xs text-muted-foreground">Create a project to organize credentials, or keep this personal.</p>}
     </div>
     <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="credential-url">URL <span className="text-muted-foreground">(optional)</span></Label><Input id="credential-url" name="url" maxLength={2000} defaultValue={existing?.url} placeholder="https://" spellCheck={false}/></div>
    </div>
    <div className="flex min-w-0 flex-col gap-2"><Label htmlFor="credential-notes">Notes <span className="text-muted-foreground">(optional)</span></Label><Textarea id="credential-notes" name="notes" rows={3} maxLength={16000} defaultValue={existing?.notes} placeholder="Additional details for this credential"/></div>
   </fieldset>
   {error&&<Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
  </div>
  <DialogFooter><Button type="button" size="sm" variant="outline" disabled={pending} onClick={onCancel}>Cancel</Button><Button type="submit" size="sm" disabled={pending}>{pending?<PendingContent label="Encrypting and saving…"/>:"Save credential"}</Button></DialogFooter>
 </form>;
}
