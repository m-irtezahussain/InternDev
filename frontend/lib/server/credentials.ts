import { NextRequest, NextResponse } from "next/server";
import { authenticatedFetch, sameOrigin, sessionError } from "./session";
const positive = (value: unknown): value is number => Number.isInteger(value) && Number(value)>0 && Number(value)<=2_147_483_647;
export async function credentialProxy(request: NextRequest, id?: string, reveal = false) {
 if(request.method!=="GET"&&!sameOrigin(request))return NextResponse.json({error:"Invalid origin"},{status:403});
 if(id!==undefined&&(!/^[1-9]\d*$/.test(id)||!positive(Number(id))))return NextResponse.json({error:"Invalid credential"},{status:400});
 let body: string | undefined;
 if(!reveal&&(request.method==="POST"||request.method==="PATCH")){
  try{
   const raw=await request.text();if(raw.length>91_000)throw new Error();
   const data:unknown=JSON.parse(raw);
   if(!data||typeof data!=="object"||Array.isArray(data))throw new Error();
   const value=data as Record<string,unknown>,create=request.method==="POST";
   const allowed=["owner_id","payload","encryption_version","project_id",create?"crypto_id":"expected_revision"];
   if(Object.keys(value).some(key=>!allowed.includes(key))||!positive(value.owner_id)||value.encryption_version!==1||typeof value.payload!=="string"||!/^[A-Za-z0-9_-]{55,90000}$/.test(value.payload)||(value.project_id!=null&&!positive(value.project_id)))throw new Error();
   if(create?(typeof value.crypto_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value.crypto_id)):!positive(value.expected_revision))throw new Error();
   body=JSON.stringify(value);
  }catch{return NextResponse.json({error:"Invalid encrypted credential"},{status:400});}
 }
 const project=request.nextUrl.searchParams.get("project_id"),free=request.nextUrl.searchParams.get("free")==="true",offset=Number(request.nextUrl.searchParams.get("offset")||0);
 if(!Number.isSafeInteger(offset)||offset<0||(project&&(!/^[1-9]\d*$/.test(project)||!positive(Number(project))))||(project&&free))return NextResponse.json({error:"Invalid page or filter"},{status:400});
 const query=`limit=20&offset=${offset}${project?`&project_id=${project}`:free?"&free=true":""}`;
 const path=id?`/credentials/${id}${reveal?"/reveal":""}`:request.method==="GET"?`/credentials/?${query}`:"/credentials/create";
 try{
  const {response,apply}=await authenticatedFetch(request,path,{method:request.method,...(body?{body,headers:{"Content-Type":"application/json"}}:{})});
  if(!response.ok)return apply(NextResponse.json({error:response.status===409?"This credential changed in another session. Reload before saving.":response.status===404?"Credential not found.":"Couldn’t load or save this credential. Please retry."},{status:response.status>=500?502:response.status}));
  return apply(response.status===204?new NextResponse(null,{status:204}):NextResponse.json(await response.json(),{status:response.status}));
 }catch(error){return sessionError(error);}
}
