"use client";
import { useState } from "react";
import { PendingContent } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert,AlertDescription } from "@/components/reui/alert";
export function RecoveryConfirmation({value,onContinue,busy=false}:{value:string;onContinue:()=>void;busy?:boolean}){
 const [confirmed,setConfirmed]=useState(false);
 return <div className="flex flex-col gap-4"><Alert variant="warning"><AlertDescription>Save this recovery key somewhere private outside internDev. Losing both your master password and this key makes your items unrecoverable.</AlertDescription></Alert><Label htmlFor="recovery-key">Your recovery key</Label><Input id="recovery-key" value={value} readOnly autoComplete="off" spellCheck={false} onFocus={event=>event.currentTarget.select()}/><Label className="flex items-start gap-2"><input type="checkbox" disabled={busy} checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>I saved my recovery key in a safe place.</Label><Button type="button" disabled={!confirmed||busy} aria-busy={busy} onClick={onContinue}>{busy?<PendingContent label="Opening workspace…"/>:"Continue"}</Button></div>;
}
