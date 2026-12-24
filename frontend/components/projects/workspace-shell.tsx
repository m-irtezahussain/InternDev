"use client";
import Link from "@/components/shared/loading-link";
import { useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { KeyRound, NotebookPen, FolderKanban, LogOut, LockKeyhole, Terminal } from "lucide-react";
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarFooter, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { VaultGate } from "@/components/vault/vault-gate";
import { lockVault } from "@/lib/vault/memory";
import { PendingContent } from "@/components/shared/loading-state";
import { Alert, AlertDescription } from "@/components/reui/alert";
export function WorkspaceShell({ children, section = "Projects" }: { children: ReactNode; section?: "Projects" | "Notes" | "Credentials" }) {
 const pathname=usePathname();
 const currentSection=pathname
  ? pathname==="/projects"||pathname.startsWith("/projects/")?"Projects"
   : pathname==="/notes"||pathname.startsWith("/notes/")?"Notes"
   : pathname==="/credentials"||pathname.startsWith("/credentials/")?"Credentials":undefined
  : section;
 const router = useRouter(); const [pending, setPending] = useState(false); const [error, setError] = useState("");
 async function logout() {
  if (pending) return;
  if (!window.dispatchEvent(new Event("interndev:before-logout", {cancelable:true}))) { setError("Save your note before logging out, then try again."); return; }
  setPending(true); setError("");
  try { const response = await fetch("/api/auth/logout", { method: "POST" }); if (!response.ok) throw new Error(); lockVault(); router.replace("/login"); router.refresh(); }
  catch { setError("Couldn’t log out. Please retry."); setPending(false); }
 }
 return <VaultGate><TooltipProvider><SidebarProvider><Sidebar><SidebarHeader><Link href="/projects" className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Terminal size={20} aria-hidden="true"/>internDev</Link></SidebarHeader><SidebarContent><SidebarGroup><SidebarGroupLabel>Workspace</SidebarGroupLabel><SidebarMenu><SidebarMenuItem><SidebarMenuButton asChild isActive={currentSection === "Projects"}><Link href="/projects" aria-current={currentSection === "Projects" ? "page" : undefined}><FolderKanban aria-hidden="true"/>Projects</Link></SidebarMenuButton></SidebarMenuItem><SidebarMenuItem><SidebarMenuButton asChild isActive={currentSection === "Notes"}><Link href="/notes" aria-current={currentSection === "Notes" ? "page" : undefined}><NotebookPen aria-hidden="true"/>Notes</Link></SidebarMenuButton></SidebarMenuItem><SidebarMenuItem><SidebarMenuButton asChild isActive={currentSection === "Credentials"}><Link href="/credentials" aria-current={currentSection === "Credentials" ? "page" : undefined}><KeyRound aria-hidden="true"/>Credentials</Link></SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup></SidebarContent><SidebarFooter><SidebarMenu><SidebarMenuItem><SidebarMenuButton type="button" disabled={pending} onClick={()=>{if(window.dispatchEvent(new Event("interndev:before-logout",{cancelable:true})))lockVault();else setError("Save your note before locking the vault.");}}><LockKeyhole aria-hidden="true"/>Lock vault</SidebarMenuButton></SidebarMenuItem></SidebarMenu>{error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}<SidebarMenu><SidebarMenuItem><SidebarMenuButton type="button" onClick={logout} disabled={pending} aria-busy={pending}>{pending ? <PendingContent label="Logging out…"/> : <><LogOut aria-hidden="true"/>Log out</>}</SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarFooter></Sidebar><SidebarInset><header className="flex items-center gap-2 border-b p-4"><SidebarTrigger type="button"/><span className="text-sm text-muted-foreground">Workspace{currentSection?` / ${currentSection}`:""}</span></header><div className="flex min-w-0 flex-col gap-6 p-4 md:p-8">{children}</div></SidebarInset></SidebarProvider></TooltipProvider></VaultGate>;
}
