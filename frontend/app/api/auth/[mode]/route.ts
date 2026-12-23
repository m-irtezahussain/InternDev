import { NextRequest,NextResponse } from "next/server";
import { apiBase,sameOrigin,setSession } from "@/lib/server/session";
const routes:Record<string,string>={signup:"register",login:"login",parameters:"parameters",recover:"recover","recovery-parameters":"recovery-parameters"};
const fields=new Set(["name","email","password","auth_key","salt","wrapped_vault_key","recovery_wrapped_key","recovery_auth","recovery_credential","vault_version"]);
export async function POST(request:NextRequest,context:{params:Promise<{mode:string}>}){
 const {mode}=await context.params;
 if(!Object.hasOwn(routes,mode))return NextResponse.json({error:"Not found"},{status:404});
 if(!sameOrigin(request))return NextResponse.json({error:"Invalid origin"},{status:403});
 let data:Record<string,unknown>;
 try{
  data=await request.json();
  if(!data||Array.isArray(data)||typeof data.email!=="string"||data.email.length>254||Object.entries(data).some(([key,value])=>!fields.has(key)||(key==="vault_version"?value!==1:typeof value!=="string"||value.length>1024))||(mode==="signup"&&"password" in data))throw new Error();
  if(data.password!==undefined&&(typeof data.password!=="string"||data.password.length>180))throw new Error();
  if(mode==="signup"&& (typeof data.name!=="string"||!data.name.trim()||data.name.trim().length>50))throw new Error();
  data.email=data.email.trim().toLowerCase();if(typeof data.name==="string")data.name=data.name.trim();
 }catch{return NextResponse.json({error:"Invalid fields"},{status:400});}
 try{
  const upstream=await fetch(`${apiBase()}/auth/${routes[mode]}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!upstream.ok)return NextResponse.json({error:upstream.status===429?"Too many attempts. Please try again later.":"Authentication failed. Check your details and try again."},{status:upstream.status===400&&mode==="login"?401:upstream.status>=500?502:upstream.status});
  const body=await upstream.json();
  const response=NextResponse.json(["parameters","recovery-parameters"].includes(mode)?body:{success:true,...(typeof body.owner_id==="number"?{owner_id:body.owner_id}:{})});
  response.headers.set("Cache-Control","no-store");
  if(mode==="login"||mode==="recover")setSession(response,body);
  return response;
 }catch{return NextResponse.json({error:"Service unavailable. Please try again."},{status:503});}
}
