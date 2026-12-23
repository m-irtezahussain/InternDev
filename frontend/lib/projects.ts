"use client";
import { apiRequest,AuthenticationRequired } from "./api";
import { readItems,writeItem } from "./vault/items";
export { AuthenticationRequired };
export interface Project {id:number;name:string;description:string|null;created_at:string;updated_at:string}
export interface ProjectInput {name:string;description:string|null}
export const listProjects=(offset:number)=>readItems<Project>("projects",`?offset=${offset}`);
export async function saveProject(data:ProjectInput,id?:number){
 if(!data.name.trim()||data.name.trim().length>100||(data.description?.length||0)>2000)throw new Error("Use a name up to 100 characters and description up to 2,000.");
 return writeItem("projects",{name:data.name.trim(),description:data.description},id);
}
export const deleteProject=(id:number)=>apiRequest<void>(`/api/projects/${id}`,{method:"DELETE"});
