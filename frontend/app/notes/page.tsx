import { NotesScreen } from "@/components/notes/notes-screen";
import { WorkspaceShell } from "@/components/projects/workspace-shell";
import { notFound } from "next/navigation";
export const metadata={title:"Notes"};
export default async function NotesPage({searchParams}:{searchParams:Promise<{project_id?:string;free?:string}>}){
 const params=await searchParams;
 if(params.project_id && (!/^[1-9]\d*$/.test(params.project_id)||!Number.isSafeInteger(Number(params.project_id))))notFound();
 return <WorkspaceShell section="Notes"><NotesScreen key={`${params.project_id||"all"}-${params.free}`} project={params.project_id?Number(params.project_id):undefined} free={params.free==="true"}/></WorkspaceShell>;
}
