"use client";
import { useState,useTransition,type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Card,CardHeader,CardTitle,CardDescription,CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert,AlertDescription } from "@/components/reui/alert";
import { PendingContent } from "@/components/shared/loading-state";
import Link from "@/components/shared/loading-link";
import { recoverVault } from "@/lib/vault/client";
import { RecoveryConfirmation } from "./recovery-confirmation";
export function RecoveryForm(){
 const router=useRouter();const [routing,startTransition]=useTransition();const [pending,setPending]=useState(false),[error,setError]=useState(""),[key,setKey]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();if(pending)return;const form=event.currentTarget,data=new FormData(form);setPending(true);setError("");if(data.get("password")!==data.get("confirm")){setError("Master passwords do not match.");setPending(false);return;}try{setKey(await recoverVault(String(data.get("email")),String(data.get("recovery")),String(data.get("password"))));form.reset();}catch(error){setError(error instanceof Error?error.message:"Recovery failed");}finally{setPending(false);}}
 return <main className="flex min-h-dvh items-center justify-center p-4"><Card className="w-full max-w-sm"><CardHeader><CardTitle>Recover your vault</CardTitle><CardDescription>Your recovery key unlocks your existing items. A successful recovery replaces your password and recovery key.</CardDescription></CardHeader><CardContent>{key?<RecoveryConfirmation value={key} busy={routing} onContinue={()=>{setKey("");startTransition(()=>{router.replace("/projects");router.refresh();});}}/>:<form onSubmit={submit} className="flex flex-col gap-4" aria-busy={pending}>{error&&<Alert role="alert" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<Label htmlFor="recover-email">Email</Label><Input id="recover-email" name="email" type="email" autoComplete="email" required disabled={pending}/><Label htmlFor="recover-key">Recovery key</Label><Input id="recover-key" name="recovery" type="password" autoComplete="off" required disabled={pending}/><Label htmlFor="recover-password">New master password</Label><Input id="recover-password" name="password" type="password" minLength={12} maxLength={180} autoComplete="new-password" required disabled={pending}/><Label htmlFor="recover-confirm">Confirm new master password</Label><Input id="recover-confirm" name="confirm" type="password" minLength={12} maxLength={180} autoComplete="new-password" required disabled={pending}/><Button type="submit" disabled={pending}>{pending?<PendingContent label="Recovering vault…"/>:"Recover vault"}</Button><Link href="/login" className="text-sm underline underline-offset-4">Back to login</Link></form>}</CardContent></Card></main>;
}
