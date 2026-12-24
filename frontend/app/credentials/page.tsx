import { CredentialsScreen } from "@/components/credentials/credentials-screen";
import { WorkspaceShell } from "@/components/projects/workspace-shell";
import { notFound } from "next/navigation";
export const metadata={title:"Credentials"};
export default async function CredentialsPage({searchParams}:{searchParams:Promise<{project_id?:string;free?:string}>}){
 const params=await searchParams;
 if(params.project_id&&(!/^[1-9]\d*$/.test(params.project_id)||Number(params.project_id)>2_147_483_647))notFound();
 if(params.project_id&&params.free==="true")notFound();
 return <WorkspaceShell section="Credentials"><CredentialsScreen key={`${params.project_id||"all"}-${params.free}`} project={params.project_id?Number(params.project_id):undefined} free={params.free==="true"}/></WorkspaceShell>;
}
