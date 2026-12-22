"use client";
import Link from "@/components/shared/loading-link";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { NotebookPen, FolderKanban, LogOut, Terminal } from "lucide-react";
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarFooter, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PendingContent } from "@/components/shared/loading-state";
import { Alert, AlertDescription } from "@/components/reui/alert";
export function WorkspaceShell({ children, section = "Projects" }: { children: ReactNode; section?: "Projects" | "Notes" }) {
 const router = useRouter(); const [pending, setPending] = useState(false); const [error, setError] = useState("");
 async function logout() {
  if (pending) return;
  if (!window.dispatchEvent(new Event("interndev:before-logout", {cancelable:true}))) { setError("Save your note before logging out, then try again."); return; }
  setPending(true); setError("");
  try { const response = await fetch("/api/auth/logout", { method: "POST" }); if (!response.ok) throw new Error(); router.replace("/login"); router.refresh(); }
  catch { setError("Couldn’t log out. Please retry."); setPending(false); }
 }
 return <TooltipProvider><SidebarProvider><Sidebar><SidebarHeader><Link href="/projects" className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Terminal size={20} aria-hidden="true"/>internDev</Link></SidebarHeader><SidebarContent><SidebarGroup><SidebarGroupLabel>Workspace</SidebarGroupLabel><SidebarMenu><SidebarMenuItem><SidebarMenuButton asChild isActive={section === "Projects"}><Link href="/projects" aria-current={section === "Projects" ? "page" : undefined}><FolderKanban aria-hidden="true"/>Projects</Link></SidebarMenuButton></SidebarMenuItem><SidebarMenuItem><SidebarMenuButton asChild isActive={section === "Notes"}><Link href="/notes" aria-current={section === "Notes" ? "page" : undefined}><NotebookPen aria-hidden="true"/>Notes</Link></SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup></SidebarContent><SidebarFooter>{error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}<SidebarMenu><SidebarMenuItem><SidebarMenuButton type="button" onClick={logout} disabled={pending} aria-busy={pending}>{pending ? <PendingContent label="Logging out…"/> : <><LogOut aria-hidden="true"/>Log out</>}</SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarFooter></Sidebar><SidebarInset><header className="flex items-center gap-2 border-b p-4"><SidebarTrigger type="button"/><span className="text-sm text-muted-foreground">Workspace / {section}</span></header><div className="flex min-w-0 flex-col gap-6 p-4 md:p-8">{children}</div></SidebarInset></SidebarProvider></TooltipProvider>;
}
