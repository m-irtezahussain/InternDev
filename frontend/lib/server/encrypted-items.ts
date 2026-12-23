import { NextRequest,NextResponse } from "next/server";
import { authenticatedFetch,sameOrigin,sessionError } from "./session";
export async function itemProxy(request:NextRequest,kind:"projects"|"notes",id?:string){
 if(request.method!=="GET"&&!sameOrigin(request))return NextResponse.json({error:"Invalid origin"},{status:403});
 if(id!==undefined&&!/^[1-9]\d*$/.test(id))return NextResponse.json({error:"Invalid item"},{status:400});
 let body:string|undefined;
 if(request.method==="POST"||request.method==="PATCH"){
  try{
   const raw=await request.text();if(raw.length>2_100_000)throw new Error();
   const data=JSON.parse(raw);const allowed=["owner_id","crypto_id","payload","encryption_version","expected_revision","project_id"];
   if(!data||Object.keys(data).some(key=>!allowed.includes(key))||!Number.isSafeInteger(data.owner_id)||data.owner_id<1||typeof data.crypto_id!=="string"||!/^[0-9a-f-]{36}$/i.test(data.crypto_id)||typeof data.payload!=="string"||!/^[A-Za-z0-9_-]{55,2000000}$/.test(data.payload)||data.encryption_version!==1||!Number.isSafeInteger(data.expected_revision)||data.expected_revision<0||(data.project_id!=null&&(!Number.isSafeInteger(data.project_id)||data.project_id<1)))throw new Error();
   body=JSON.stringify(data);
  }catch{return NextResponse.json({error:"Invalid encrypted item"},{status:400});}
 }
 const offset=Number(request.nextUrl.searchParams.get("offset")||0),project=request.nextUrl.searchParams.get("project_id"),free=request.nextUrl.searchParams.get("free")==="true";
 if(!Number.isSafeInteger(offset)||offset<0||(project&&!/^[1-9]\d*$/.test(project))||(project&&free))return NextResponse.json({error:"Invalid page or filter"},{status:400});
 const query=`limit=20&offset=${offset}${project?`&project_id=${project}`:free?"&free=true":""}`;
 const path=kind==="projects"?(request.method==="GET"?(id?`/projects/${id}`:`/projects/projects?${query}`):request.method==="DELETE"?`/projects/delete/${id}`:id?`/projects/update/${id}`:"/projects/create"):(id?`/notes/${id}`:request.method==="GET"?`/notes?${query}`:"/notes/create");
 try{
  const {response,apply}=await authenticatedFetch(request,path,{method:kind==="projects"&&request.method!=="GET"?"POST":request.method==="PATCH"?"POST":request.method,...(body?{body,headers:{"Content-Type":"application/json"}}:{})});
  if(!response.ok)return apply(NextResponse.json({error:response.status===409?"This item changed in another session. Reload before saving.":response.status===404?"Item not found.":"Couldn’t load or save this item. Please retry."},{status:response.status>=500?502:response.status}));
  return apply(response.status===204?new NextResponse(null,{status:204}):NextResponse.json(await response.json(),{status:response.status}));
 }catch(error){return sessionError(error);}
}
