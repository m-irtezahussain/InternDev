"use client";
import Link from "@/components/shared/loading-link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { PendingContent } from "@/components/shared/loading-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/reui/alert";
import { Brand } from "@/components/marketing/brand";
import { RecoveryConfirmation } from "@/components/vault/recovery-confirmation";
import { submitAuth } from "@/lib/auth";
export function AuthForm({ mode }: { mode: "signup" | "login" }) {
 const router = useRouter();
 const [routing,startTransition]=useTransition();
 const signup = mode === "signup";
 const [visible, setVisible] = useState(false);
 const [pending, setPending] = useState(false);
 const [error, setError] = useState("");
 const busy=pending||routing;
 const [success, setSuccess] = useState(false);
 const [legacy,setLegacy]=useState(false);
 const [recovery,setRecovery]=useState("");
 async function onSubmit(event: FormEvent<HTMLFormElement>) {
  event.preventDefault(); if (busy) return; setPending(true); setError("");
  const form=event.currentTarget;
 const data = new FormData(form);
 if(signup&&data.get("password")!==data.get("confirm")){setError("Master passwords do not match.");setPending(false);return;}
  try { const recoveryKey=await submitAuth(mode, { email: String(data.get("email")), password: String(data.get("password")), legacy, ...(signup ? { name: String(data.get("name")) } : {}) }); form.reset(); if (recoveryKey) { setRecovery(recoveryKey); setSuccess(true); } else if (signup) setSuccess(true); else { startTransition(()=>{router.replace("/projects"); router.refresh();}); } }
  catch (e) { setError(e instanceof Error ? e.message : "Something went wrong. Please try again."); }
  finally { setPending(false); }
 }
 return <main className="auth-page"><header className="site-container auth-header"><Brand/><Link href="/" className="text-sm text-muted-foreground hover:text-foreground">Back to home ↗</Link></header><div className="auth-main"><div className="auth-intro"><span className="eyebrow">YOUR IDEAS DESERVE A HOME</span><h1>{signup ? <>A little less scattered.<br/>A lot more you.</> : <>Your headspace,<br/>right where you left it.</>}</h1><p className="text-sm text-muted-foreground">Resources worth keeping. Projects worth finishing.<br/>One personal space to bring it all together.</p><div className="auth-terminal" aria-hidden="true"><div className="flex items-center gap-2 text-muted-foreground"><span>~/your-workspace</span><span>—</span></div><p><span className="text-muted-foreground">$</span> interndev init</p><p>✓ A place for your resources</p><p>✓ Context for every project</p><p>✓ Room for your next big idea</p><p className="text-muted-foreground">Ready when you are. ▌</p></div><p className="text-xs text-muted-foreground">Made for the developer. And the person behind the code.</p></div><div className="auth-card-wrap"><Card className="w-full max-w-sm"><CardHeader><span className="auth-emblem"><LockKeyhole size={20} aria-hidden="true"/></span><CardTitle>{signup ? "Create your workspace" : "Welcome back"}</CardTitle><CardDescription>{signup ? "Your developer life, a little more organized." : "Log in to your personal developer workspace."}</CardDescription></CardHeader><CardContent>{success ? <RecoveryConfirmation value={recovery} busy={routing} onContinue={()=>{setRecovery("");startTransition(()=>{router.replace(signup?"/login":"/projects");router.refresh();});}}/> : <form onSubmit={onSubmit} className="flex flex-col gap-4" aria-busy={busy}>{signup && <div className="flex flex-col gap-2"><Label htmlFor="name">Your name</Label><Input id="name" name="name" placeholder="Alex Morgan" autoComplete="name" maxLength={50} required disabled={busy}/></div>}<div className="flex flex-col gap-2"><Label htmlFor="email">Email address</Label><Input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" maxLength={254} required disabled={busy}/></div><div className="flex flex-col gap-2"><Label htmlFor="password">{legacy?"Old login password":"Master password"}</Label><div className="password-field"><Input id="password" name="password" type={visible ? "text" : "password"} placeholder={signup ? "Create a strong password" : "Enter your password"} autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 12 : 1} maxLength={180} aria-describedby={signup ? "password-help" : undefined} required disabled={busy}/><Button type="button" variant="ghost" size="icon" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible ? <EyeOff aria-hidden="true"/> : <Eye aria-hidden="true"/>}</Button></div>{signup && <p id="password-help" className="text-xs text-muted-foreground">Use at least 12 characters. This password unlocks your encryption key.</p>}</div>{signup&&<div className="flex flex-col gap-2"><Label htmlFor="confirm-password">Confirm master password</Label><Input id="confirm-password" name="confirm" type="password" minLength={12} maxLength={180} autoComplete="new-password" required disabled={busy}/></div>}{!signup&&<Label className="flex items-start gap-2"><input type="checkbox" checked={legacy} disabled={busy} onChange={event=>setLegacy(event.target.checked)}/>Use my old login password to migrate an unencrypted account. Never enter an encryption master password in this mode.</Label>}{error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}<Button type="submit" disabled={busy} className="w-full">{busy ? <PendingContent label={routing ? "Opening workspace…" : signup ? "Creating your account…" : "Logging in…"}/> : <>{signup ? "Create account" : "Log in"}<ArrowRight aria-hidden="true"/></>}</Button></form>}</CardContent><CardFooter className="justify-center"><p className="text-sm text-muted-foreground">{signup ? "Already have an account?" : "New to internDev?"} <Link className="text-foreground font-medium underline underline-offset-4" href={signup ? "/login" : "/signup"}>{signup ? "Log in" : "Create an account"}</Link></p></CardFooter></Card><Link href="/recover" className="text-sm text-muted-foreground underline underline-offset-4">Recover your vault</Link><p className="flex items-center gap-2 text-xs text-muted-foreground"><LockKeyhole size={12} aria-hidden="true"/> Your space. Your pace. Your next chapter.</p></div></div><footer className="site-container auth-footer text-xs text-muted-foreground">internDev — A personal space for a developer’s mind.</footer></main>;
}
