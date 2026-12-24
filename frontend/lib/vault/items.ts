"use client";
import { apiRequest } from "../api";
import { activeVault } from "./memory";
import { encryptItem,decryptItem } from "./crypto";
export interface EncryptedItem {id:number;user_id:number;crypto_id:string;payload:string;encryption_version:number;revision:number;project_id:number|null;created_at:string;updated_at:string}
type Kind="projects"|"notes"|"credentials";
const metadata=new Map<string,EncryptedItem>();
const cacheKey=(owner:number,kind:Kind,id:number)=>`${owner}:${kind}:${id}`;
export async function openItem<T extends object>(kind:Kind,item:EncryptedItem):Promise<T&EncryptedItem>{
 const {owner,key}=activeVault();
 if(item.user_id!==owner||item.encryption_version!==1||!item.payload)throw new Error("Item account or version mismatch. Unlock this account again.");
 const value=await decryptItem<T>(key,owner,kind,item.crypto_id,item.payload);
 if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Invalid item content");
 metadata.set(cacheKey(owner,kind,item.id),item);
 // Decrypted JSON cannot override server-owned metadata or ownership.
 return {...value,...item};
}
export async function readItems<T extends object>(kind:Kind,query:string){const data=await apiRequest<EncryptedItem[]>(`/api/${kind}${query}`);return Promise.all(data.map(item=>openItem<T>(kind,item)));}
export async function readItem<T extends object>(kind:Kind,id:number){return openItem<T>(kind,await apiRequest<EncryptedItem>(`/api/${kind}/${id}`));}
export async function writeItem<T extends object>(kind:Kind,value:T,id?:number,project_id:number|null=null,createId?:string):Promise<T&EncryptedItem>{
 const {owner,key}=activeVault();let previous=id?metadata.get(cacheKey(owner,kind,id)):undefined;
 if(id&&!previous){previous=await apiRequest<EncryptedItem>(`/api/${kind}/${id}`);if(previous.user_id!==owner)throw new Error("Account changed. Unlock again.");}
 const crypto_id=previous?.crypto_id||createId||crypto.randomUUID();
 const payload=await encryptItem(key,owner,kind,crypto_id,value);
 const item=await apiRequest<EncryptedItem>(`/api/${kind}${id?`/${id}`:""}`,{method:id?"PATCH":"POST",body:JSON.stringify({owner_id:owner,...(kind!=="credentials"||!id?{crypto_id}:{}),payload,encryption_version:1,...(kind!=="credentials"||id?{expected_revision:previous?.revision||0}:{}),...(kind!=="projects"?{project_id:project_id??null}:{})})});
 const opened=await openItem<T>(kind,item);
 const matches=(Object.keys(value) as (keyof T)[]).every(field=>JSON.stringify(opened[field])===JSON.stringify(value[field]));
 if(!matches){
  if(id)throw new Error("Saved content could not be verified. Reload before editing.");
  // A create response may have been lost before further edits were made.
  return writeItem<T>(kind,value,item.id,project_id,createId);
 }
 return opened;
}
