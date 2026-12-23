"use client";
import { apiRequest } from "../api";
import { sodium,createMaterial,derive,unwrapKey,decode,recoveryCredential,encryptItem,decryptItem } from "./crypto";
import { unlockVault,activeVault,lockVault } from "./memory";
import type { EncryptedItem } from "./items";
export interface VaultStatus {owner_id:number;email:string;salt:string|null;wrapped_vault_key:string|null;recovery_wrapped_key:string|null;vault_version:number;remaining:number}
export const vaultStatus=()=>apiRequest<VaultStatus>("/api/vault/status");
export async function setupExisting(password:string,legacyPassword:string){
 if(password.length<12||password===legacyPassword)throw new Error("Choose a new master password of at least 12 characters, different from your old login password.");
 const status=await vaultStatus();if(status.vault_version)throw new Error("Vault already exists. Unlock it instead.");
 const authenticated=await apiRequest<{owner_id:number}>("/api/auth/login",{method:"POST",body:JSON.stringify({email:status.email,password:legacyPassword})});
 if(authenticated.owner_id!==status.owner_id)throw new Error("Account changed. Sign in again.");
 const created=await createMaterial(password);
 try{await apiRequest("/api/vault/setup",{method:"POST",body:JSON.stringify({...created.material,expected_owner_id:status.owner_id})});lockVault();unlockVault(status.owner_id,created.vault);return created.recoveryKey;}catch(error){created.vault.fill(0);throw error;}
}
export async function unlockExisting(password:string,status?:VaultStatus){
 const metadata=status||await vaultStatus();
 if(!metadata.salt||!metadata.wrapped_vault_key||metadata.vault_version!==1)throw new Error("Vault setup is required");
 const derived=await derive(password,metadata.salt);
 try{const key=await unwrapKey(metadata.wrapped_vault_key,derived.wrap,"password");unlockVault(metadata.owner_id,key);}finally{derived.wrap.fill(0);}
}
export async function registerEncrypted(name:string,email:string,password:string){
 const created=await createMaterial(password);
 try{await apiRequest("/api/auth/signup",{method:"POST",body:JSON.stringify({name,email,...created.material})});return created.recoveryKey;}finally{created.vault.fill(0);}
}
export async function loginEncrypted(email:string,password:string,allowLegacy=false){
 const parameters=await apiRequest<{legacy:boolean;salt:string;vault_version:number}>("/api/auth/parameters",{method:"POST",body:JSON.stringify({email})});
 if(parameters.legacy){
  if(!allowLegacy)throw new Error("This is an old account. Select old-account login and enter your old login password. You will choose a different master password next.");
  // Only the one-time legacy login uses the old password-based API.
  await apiRequest("/api/auth/login",{method:"POST",body:JSON.stringify({email,password})});
  lockVault();
  return "";
 }
 if(allowLegacy)throw new Error("This account is already encrypted. Use master-password login instead.");
 if(parameters.vault_version!==1)throw new Error("Unsupported vault version");
 const derived=await derive(password,parameters.salt);
 try{
  const authenticated=await apiRequest<{owner_id:number}>("/api/auth/login",{method:"POST",body:JSON.stringify({email,auth_key:derived.auth_key})});
  lockVault();
  const metadata=await vaultStatus();
  if(metadata.owner_id!==authenticated.owner_id||metadata.salt!==parameters.salt||!metadata.wrapped_vault_key)throw new Error("Account changed. Please sign in again.");
  unlockVault(metadata.owner_id,await unwrapKey(metadata.wrapped_vault_key,derived.wrap,"password"));return "";
 }finally{derived.wrap.fill(0);}
}
export async function recoverVault(email:string,recoveryKey:string,password:string){
 const s=await sodium(),recovery=await decode(recoveryKey.trim(),32);let vault:Uint8Array|undefined;
 try{
  const params=await apiRequest<{recovery_wrapped_key:string}>("/api/auth/recovery-parameters",{method:"POST",body:JSON.stringify({email})});
  vault=await unwrapKey(params.recovery_wrapped_key,recovery,"recovery");
  const credential=await recoveryCredential(recovery),created=await createMaterial(password,vault);
  const authenticated=await apiRequest<{owner_id:number}>("/api/auth/recover",{method:"POST",body:JSON.stringify({email,recovery_credential:credential,...created.material})});
  lockVault();const status=await vaultStatus();if(status.owner_id!==authenticated.owner_id)throw new Error("Account changed. Sign in again.");unlockVault(status.owner_id,vault);vault=undefined;return created.recoveryKey;
 }finally{s.memzero(recovery);if(vault)s.memzero(vault);}
}
interface Legacy {id:number;user_id:number;crypto_id:string;revision:number;project_id:number|null;name:string|null;description:string|null;title:string|null;content:string|null;content_format:"plain"|"tiptap"|null}
export async function migrateVault(progress:(count:number)=>void){
 const {owner,key}=activeVault();let migrated=0;
 for(const kind of ["projects","notes"] as const){
  for(;;){
   const items=await apiRequest<Legacy[]>(`/api/vault/legacy?kind=${kind}`);if(!items.length)break;
   for(const item of items){
    if(activeVault().owner!==owner||item.user_id!==owner)throw new Error("Account changed. Unlock again.");
    const value=kind==="projects"?{name:item.name||"Untitled project",description:item.description}:{title:item.title||"Untitled note",content:item.content||"",content_format:item.content_format||"plain"};
    const payload=await encryptItem(key,owner,kind,item.crypto_id,value);
    const result=await apiRequest<EncryptedItem>(`/api/vault/migrate/${kind}/${item.id}`,{method:"POST",body:JSON.stringify({owner_id:owner,crypto_id:item.crypto_id,payload,encryption_version:1,expected_revision:item.revision,...(kind==="notes"?{project_id:item.project_id}:{})})});
    const check=await decryptItem(key,owner,kind,item.crypto_id,result.payload);
    if(JSON.stringify(check)!==JSON.stringify(value))throw new Error("Migration verification failed. Stop and retry before editing.");
    migrated++;progress(migrated);
   }
  }
 }
}
