"use client";
import { apiRequest } from "./api";
import { readItems, writeItem, type EncryptedItem } from "./vault/items";
export interface CredentialFields {platform?:string;name:string;username:string;secret:string;url:string;notes:string}
export type Credential=CredentialFields & EncryptedItem & {last_revealed_at:string|null};
export type CredentialInput=CredentialFields & {project_id:number|null;crypto_id:string};
export const listCredentials=(offset:number,project?:number,free=false)=>readItems<Credential>("credentials",`?offset=${offset}${project?`&project_id=${project}`:free?"&free=true":""}`);
export async function saveCredential(data:CredentialInput,id?:number){
 const fields:CredentialFields={platform:(data.platform??"").trim(),name:data.name.trim(),username:data.username,secret:data.secret,url:data.url.trim(),notes:data.notes};
 if((fields.platform?.length??0)>200||!fields.name||fields.name.length>200||!fields.secret||fields.secret.length>16000||fields.username.length>1000||fields.url.length>2000||fields.notes.length>16000)throw new Error("Enter a name and secret within the field limits.");
 // Bound UTF-8 bytes, not JS characters: wire payload is capped at 90 KB.
 if(new TextEncoder().encode(JSON.stringify(fields)).length>65000)throw new Error("This credential is too large. Shorten the secret or notes.");
 return writeItem<CredentialFields>("credentials",fields,id,data.project_id,data.crypto_id);
}
export const removeCredential=(id:number)=>apiRequest<void>(`/api/credentials/${id}`,{method:"DELETE"});
export const markCredentialRevealed=(id:number)=>apiRequest<{last_revealed_at:string|null}>(`/api/credentials/${id}/reveal`,{method:"POST"});
