import { AuthenticationRequired } from "./projects";
export interface Note {id:number;title:string;content:string;content_format?:"plain"|"tiptap";project_id:number|null;created_at:string;updated_at:string}
export interface NoteInput {title:string;content:string;content_format?:"plain"|"tiptap";project_id:number|null}
async function request<T>(path:string,init?:RequestInit):Promise<T>{
 const response=await fetch(`/api/notes${path}`,{...init,headers:{"Content-Type":"application/json"},cache:"no-store"});
 if(response.status===401)throw new AuthenticationRequired("Your session expired. Sign in in another tab, then retry saving. Your draft remains open.");
 if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||"Couldn’t reach notes. Please retry.");}
 return response.status===204?undefined as T:response.json();
}
export const listNotes=(offset:number,project?:number,free=false)=>request<Note[]>(`?offset=${offset}${project?`&project_id=${project}`:free?"&free=true":""}`);
export const saveNote=(data:NoteInput,id?:number)=>request<Note>(id?`/${id}`:"",{method:id?"PATCH":"POST",body:JSON.stringify(data)});
export const removeNote=(id:number)=>request<void>(`/${id}`,{method:"DELETE"});

export const getNote=(id:number)=>request<Note>(`/${id}`);
