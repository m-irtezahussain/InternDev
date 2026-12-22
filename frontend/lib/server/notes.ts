import { NextRequest, NextResponse } from "next/server";
import { authenticatedFetch, sameOrigin, sessionError } from "./session";
export async function noteProxy(request: NextRequest, id?: string) {
 if (request.method !== "GET" && !sameOrigin(request)) return NextResponse.json({error:"Invalid origin"},{status:403});
 if (id && !/^[1-9]\d*$/.test(id)) return NextResponse.json({error:"Invalid note"},{status:400});
 const params=new URLSearchParams();
 const offset=Number(request.nextUrl.searchParams.get("offset") || 0);
 const project=request.nextUrl.searchParams.get("project_id");
 const free=request.nextUrl.searchParams.get("free")==="true";
 if (!Number.isSafeInteger(offset)||offset<0||(project && !/^[1-9]\d*$/.test(project))||(project&&free)) return NextResponse.json({error:"Invalid filter"},{status:400});
 params.set("offset",String(offset));params.set("limit","20");if(project)params.set("project_id",project);if(free)params.set("free","true");
 let body: string | undefined;
 if(request.method==="POST"||request.method==="PATCH") {
  try {
   const data=await request.json();
   if(!data || typeof data.title!=="string"||!data.title.trim()||data.title.trim().length>200||typeof data.content!=="string"||data.content.length>(data.content_format==="tiptap"?200000:50000)||(data.content_format!==undefined && !["plain","tiptap"].includes(data.content_format))||(data.project_id!==null && data.project_id!==undefined && (!Number.isSafeInteger(data.project_id)||data.project_id<1)))throw new Error();
   body=JSON.stringify({title:data.title.trim(),content:data.content,...(data.content_format?{content_format:data.content_format}:{}),...(data.project_id!==undefined?{project_id:data.project_id}:{})});
  }catch{return NextResponse.json({error:"Enter a title (up to 200 characters) and valid note content."},{status:400});}
 }
 try {
  const {response,apply}=await authenticatedFetch(request,id?`/notes/${id}`:request.method==="GET"?`/notes?${params}`:"/notes/create",{method:request.method==="PATCH"?"POST":request.method,...(body?{body,headers:{"Content-Type":"application/json"}}:{})});
  if(!response.ok)return apply(NextResponse.json({error:response.status===404?"Note not found.":"Couldn’t load or save this note. Please try again."},{status:response.status>=500?502:response.status}));
  return apply(response.status===204?new NextResponse(null,{status:204}):NextResponse.json(await response.json(),{status:response.status}));
 }catch(error){return sessionError(error);}
}
