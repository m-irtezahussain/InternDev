"use client";
import { registerEncrypted,loginEncrypted } from "./vault/client";
export interface AuthFields {name?:string;email:string;password:string;legacy?:boolean}
export async function submitAuth(mode:"login"|"signup",fields:AuthFields):Promise<string>{
 if(mode==="signup"&&fields.password.length<12)throw new Error("Use a master password of at least 12 characters.");
 return mode==="signup"?registerEncrypted(fields.name||"",fields.email.trim().toLowerCase(),fields.password):loginEncrypted(fields.email.trim().toLowerCase(),fields.password,fields.legacy);
}
