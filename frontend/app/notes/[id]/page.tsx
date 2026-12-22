import { notFound } from "next/navigation";
import { ExistingNoteWorkspace } from "@/components/notes/editor-workspace";
import { WorkspaceShell } from "@/components/projects/workspace-shell";
export const metadata={title:"Edit note"};
export default async function EditNotePage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[1-9]\d*$/.test(id)||!Number.isSafeInteger(Number(id)))notFound();
 return <WorkspaceShell section="Notes"><ExistingNoteWorkspace key={id} id={Number(id)}/></WorkspaceShell>;
}
