"use client";
type Sodium=typeof import("libsodium-wrappers-sumo").default;
let ready:Promise<Sodium>|undefined;
export function sodium():Promise<Sodium>{
 if(typeof window==="undefined")throw new Error("Vault cryptography is available only on your device");
 return ready??=(async()=>{const s=(await import("libsodium-wrappers-sumo")).default;await s.ready;return s;})();
}
export interface VaultMaterial {salt:string;auth_key:string;wrapped_vault_key:string;recovery_wrapped_key:string;recovery_auth:string;vault_version:1}
const contexts={auth:"AUTHKEY1",wrap:"WRAPKEY1",recovery:"RECVAUTH"};
const labels={password:"interndev:v1:wrap:password",recovery:"interndev:v1:wrap:recovery"};
export async function randomKey(){return (await sodium()).randombytes_buf(32);}
export async function encode(data:Uint8Array){const s=await sodium();return s.to_base64(data,s.base64_variants.URLSAFE_NO_PADDING);}
export async function decode(data:string,length?:number){const s=await sodium();if(!/^[A-Za-z0-9_-]+$/.test(data))throw new Error("Invalid encrypted data");const bytes=s.from_base64(data,s.base64_variants.URLSAFE_NO_PADDING);if(length!==undefined&&bytes.length!==length)throw new Error("Invalid key length");return bytes;}
export async function derive(password:string,salt:string){
 const s=await sodium();const bytes=s.from_string(password);let master:Uint8Array|undefined;
 try{
  // Fixed version-1 parameters: Argon2id 1.3, ops=2, memory=64 MiB.
  await new Promise(resolve=>setTimeout(resolve,0));
  master=s.crypto_pwhash(32,bytes,await decode(salt,16),2,67108864,s.crypto_pwhash_ALG_ARGON2ID13);
  const auth=s.crypto_kdf_derive_from_key(32,1,contexts.auth,master);
  try{return {auth_key:await encode(auth),wrap:s.crypto_kdf_derive_from_key(32,2,contexts.wrap,master)};}finally{s.memzero(auth);}
 }finally{s.memzero(bytes);if(master)s.memzero(master);}
}
export async function recoveryCredential(key:Uint8Array){const s=await sodium();const auth=s.crypto_kdf_derive_from_key(32,1,contexts.recovery,key);try{return await encode(auth);}finally{s.memzero(auth);}}
export async function wrapKey(vault:Uint8Array,key:Uint8Array,kind:"password"|"recovery"){
 const s=await sodium(),nonce=s.randombytes_buf(24),encrypted=s.crypto_aead_xchacha20poly1305_ietf_encrypt(vault,labels[kind],null,nonce,key);
 const result=new Uint8Array(nonce.length+encrypted.length);result.set(nonce);result.set(encrypted,24);return encode(result);
}
export async function unwrapKey(wrapped:string,key:Uint8Array,kind:"password"|"recovery"){
 const s=await sodium(),data=await decode(wrapped,72);
 try{const vault=s.crypto_aead_xchacha20poly1305_ietf_decrypt(null,data.slice(24),labels[kind],data.slice(0,24),key);if(vault.length!==32)throw new Error();return vault;}catch{throw new Error("Couldn’t unlock the vault. Check your master password or recovery key.");}
}
export async function createMaterial(password:string,vaultKey?:Uint8Array){
 const s=await sodium(),salt=await encode(s.randombytes_buf(16)),keys=await derive(password,salt),vault=vaultKey||s.randombytes_buf(32),recovery=s.randombytes_buf(32);
 try{
  const material:VaultMaterial={salt,auth_key:keys.auth_key,wrapped_vault_key:await wrapKey(vault,keys.wrap,"password"),recovery_wrapped_key:await wrapKey(vault,recovery,"recovery"),recovery_auth:await recoveryCredential(recovery),vault_version:1};
  return {material,vault,recoveryKey:await encode(recovery)};
 }catch(error){if(!vaultKey)s.memzero(vault);throw error;}finally{s.memzero(keys.wrap);s.memzero(recovery);}
}
function aad(owner:number,kind:"projects"|"notes"|"credentials",id:string){return `interndev:item:1:${owner}:${kind}:${id}`;}
export async function encryptItem(key:Uint8Array,owner:number,kind:"projects"|"notes"|"credentials",id:string,value:unknown){
 const s=await sodium(),nonce=s.randombytes_buf(24),plain=s.from_string(JSON.stringify(value));
 try{const cipher=s.crypto_aead_xchacha20poly1305_ietf_encrypt(plain,aad(owner,kind,id),null,nonce,key),result=new Uint8Array(25+cipher.length);result[0]=1;result.set(nonce,1);result.set(cipher,25);return encode(result);}finally{s.memzero(plain);}
}
export async function decryptItem<T>(key:Uint8Array,owner:number,kind:"projects"|"notes"|"credentials",id:string,payload:string):Promise<T>{
 const s=await sodium(),data=await decode(payload);let plain:Uint8Array|undefined;
 try{if(data.length<41||data[0]!==1)throw new Error();plain=s.crypto_aead_xchacha20poly1305_ietf_decrypt(null,data.slice(25),aad(owner,kind,id),data.slice(1,25),key);return JSON.parse(s.to_string(plain)) as T;}catch{throw new Error("This item could not be decrypted or verified. Its saved data has not been changed.");}finally{if(plain)s.memzero(plain);}
}
