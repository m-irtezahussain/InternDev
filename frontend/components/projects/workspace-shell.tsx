"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { FolderKanban, LogOut, Terminal } from "lucide-react";
import { SidebarProvider, Sidebar, SidebarHeader, SidebarContent, SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarFooter, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Alert, AlertDescription } from "@/components/reui/alert";
export function WorkspaceShell({ children }: { children: ReactNode }) {
 const router = useRouter(); const [pending, setPending] = useState(false); const [error, setError] = useState("");
 async function logout() {
  setPending(true); setError("");
  try { const response = await fetch("/api/auth/logout", { method: "POST" }); if (!response.ok) throw new Error(); router.replace("/login"); router.refresh(); }
  catch { setError("Couldn’t log out. Please retry."); setPending(false); }
 }
 return <TooltipProvider><SidebarProvider><Sidebar><SidebarHeader><Link href="/projects" className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Terminal size={20} aria-hidden="true"/>internDev</Link></SidebarHeader><SidebarContent><SidebarGroup><SidebarGroupLabel>Workspace</SidebarGroupLabel><SidebarMenu><SidebarMenuItem><SidebarMenuButton asChild isActive><Link href="/projects" aria-current="page"><FolderKanban aria-hidden="true"/>Projects</Link></SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup></SidebarContent><SidebarFooter>{error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}<SidebarMenu><SidebarMenuItem><SidebarMenuButton type="button" onClick={logout} disabled={pending}><LogOut aria-hidden="true"/>{pending ? "Logging out…" : "Log out"}</SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarFooter></Sidebar><SidebarInset><header className="flex items-center gap-2 border-b p-4"><SidebarTrigger type="button"/><span className="text-sm text-muted-foreground">Workspace / Projects</span></header><div className="flex min-w-0 flex-col gap-6 p-4 md:p-8">{children}</div></SidebarInset></SidebarProvider></TooltipProvider>;
}
