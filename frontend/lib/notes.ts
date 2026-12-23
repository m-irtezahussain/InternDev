"use client";
import { apiRequest } from "./api";
import { readItems,readItem,writeItem } from "./vault/items";
export interface Note {id:number;title:string;content:string;content_format?:"plain"|"tiptap";project_id:number|null;created_at:string;updated_at:string}
export interface NoteInput {title:string;content:string;content_format?:"plain"|"tiptap";project_id:number|null;crypto_id?:string}
export const listNotes=(offset:number,project?:number,free=false)=>readItems<Note>("notes",`?offset=${offset}${project?`&project_id=${project}`:free?"&free=true":""}`);
export async function saveNote(data:NoteInput,id?:number){
 if(!data.title.trim()||data.title.trim().length>200||data.content.length>(data.content_format==="tiptap"?200000:50000))throw new Error("Your note exceeds its title or content limit.");
 return writeItem("notes",{title:data.title.trim(),content:data.content,content_format:data.content_format||"plain"},id,data.project_id,data.crypto_id);
}
export const removeNote=(id:number)=>apiRequest<void>(`/api/notes/${id}`,{method:"DELETE"});
export const getNote=(id:number)=>readItem<Note>("notes",id);
