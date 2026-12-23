export class AuthenticationRequired extends Error {}
export async function apiRequest<T>(path:string,init?:RequestInit):Promise<T>{
 const response=await fetch(path,{...init,headers:{"Content-Type":"application/json",...init?.headers},cache:"no-store"});
 if(response.status===401&&(path==="/api/auth/login"||path==="/api/auth/recover"))throw new Error(path.endsWith("recover")?"Recovery failed. Check your email and recovery key.":"Couldn’t sign in. Check your password and try again.");
 if(response.status===401)throw new AuthenticationRequired("Your session expired. Sign in again to continue.");
 if(!response.ok){const data:unknown=await response.json().catch(()=>null);throw new Error(data&&typeof data==="object"&&"error" in data&&typeof data.error==="string"?data.error:"Request failed. Please try again.");}
 return response.status===204?undefined as T:response.json();
}
