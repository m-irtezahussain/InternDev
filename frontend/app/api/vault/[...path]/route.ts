import { NextRequest,NextResponse } from "next/server";
import { authenticatedFetch,sameOrigin,sessionError,setSession } from "@/lib/server/session";
type Context={params:Promise<{path:string[]}>};
async function forward(request:NextRequest,context:Context){
 const path=(await context.params).path.join("/");
 const allowed=request.method==="GET"?["status","legacy"].includes(path):path==="setup"||/^migrate\/(projects|notes)\/[1-9]\d*$/.test(path);
 if(!allowed)return NextResponse.json({error:"Not found"},{status:404});
 if(request.method!=="GET"&&!sameOrigin(request))return NextResponse.json({error:"Invalid origin"},{status:403});
 try{
  const body=request.method==="POST"?await request.text():undefined;
  if(body&&body.length>2_100_000)return NextResponse.json({error:"Request too large"},{status:413});
  const target=path==="status"?"/vault":`/vault/${path}${path==="legacy"?request.nextUrl.search:""}`;
  const {response,apply}=await authenticatedFetch(request,target,{method:request.method,...(body?{body,headers:{"Content-Type":"application/json"}}:{})});
  if(!response.ok)return apply(NextResponse.json({error:response.status===409?"Vault or item changed. Reload and unlock again.":"Couldn’t update the vault. Please retry."},{status:response.status>=500?502:response.status}));
  const data=await response.json();const result=NextResponse.json(path==="setup"?{success:true,owner_id:data.owner_id}:data);
  apply(result);if(path==="setup")setSession(result,data);return result;
 }catch(error){return sessionError(error);}
}
export const GET=forward;export const POST=forward;
