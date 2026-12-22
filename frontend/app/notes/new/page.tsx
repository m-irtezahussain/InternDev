import { notFound } from "next/navigation";
import { NewNoteWorkspace } from "@/components/notes/editor-workspace";
import { WorkspaceShell } from "@/components/projects/workspace-shell";
export const metadata={title:"New note"};
export default async function NewNotePage({searchParams}:{searchParams:Promise<{project_id?:string}>}){
 const {project_id}=await searchParams;
 if(project_id&&(!/^[1-9]\d*$/.test(project_id)||!Number.isSafeInteger(Number(project_id))))notFound();
 return <WorkspaceShell section="Notes"><NewNoteWorkspace project={project_id?Number(project_id):undefined}/></WorkspaceShell>;
}
