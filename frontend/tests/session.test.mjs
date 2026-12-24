import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const root=path.resolve(import.meta.dirname,'..');
require.extensions['.ts']=(module,filename)=>{
 const source=readFileSync(filename,'utf8').replaceAll(/from "@\/([^\"]+)"/g,(_,name)=>`from ${JSON.stringify(path.join(root,name))}`);
 module._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename);
};
const {NextRequest,NextResponse}=require('next/server');
const {authenticatedFetch,SessionExpired,sameOrigin}=require('../lib/server/session.ts');
const {proxy}=require('../proxy.ts');
const {projectProxy}=require('../lib/server/projects.ts');
const {POST:logout}=require('../app/api/auth/logout/route.ts');
const encrypted={owner_id:1,crypto_id:'08d2f4be-6a4c-4aa5-bcaa-c4568b61c328',payload:'A'.repeat(100),encryption_version:1,expected_revision:0};
const original=globalThis.fetch;
afterEach(()=>{globalThis.fetch=original;});
const request=(cookie='',method='GET',body,origin)=>new NextRequest('http://localhost/projects',{method,headers:{cookie,...(origin?{origin}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
test('protected pages redirect anonymous visitors and remove stale cookies',async()=>{const response=await proxy(request());assert.equal(response.status,307);assert.equal(response.headers.get('location'),'http://localhost/login');assert.match(response.headers.get('set-cookie'),/Max-Age=0/);});
test('valid access tokens are verified by backend, without refresh',async()=>{let count=0;globalThis.fetch=async(url,init)=>{count++;assert.equal(init.headers.Authorization,'Bearer valid');return Response.json({id:1});};const response=await proxy(request('interndev_access=valid'));assert.equal(response.headers.get('x-middleware-next'),'1');assert.equal(count,1);});
test('expired access rotates refresh and retries with fresh access token',async()=>{const calls=[];globalThis.fetch=async(url,init)=>{calls.push(url);if(url.endsWith('/auth/refresh'))return Response.json({token:'new-access',refresh_token:'new-refresh',expires_in:1800});if(init.headers.Authorization==='Bearer expired')return new Response(null,{status:401});assert.equal(init.headers.Authorization,'Bearer new-access');return Response.json([]);};const result=await authenticatedFetch(request('interndev_access=expired; interndev_refresh=rotate-test'),'/projects/projects');const response=result.apply(NextResponse.json([]));assert.equal(calls.length,3);assert.match(response.headers.get('set-cookie'),/new-refresh/);assert.match(response.headers.get('set-cookie'),/HttpOnly/);});
test('parallel rotations share one refresh request',async()=>{let rotations=0;globalThis.fetch=async(url)=>{if(url.endsWith('/auth/refresh')){rotations++;await new Promise(resolve=>setTimeout(resolve,5));return Response.json({token:'parallel-access',refresh_token:'parallel-refresh',expires_in:60});}return Response.json([]);};await Promise.all([1,2,3].map(()=>authenticatedFetch(request('interndev_refresh=parallel-test'),'/projects/projects')));assert.equal(rotations,1);});
test('revoked refresh ends session; network errors do not become authentication failures',async()=>{globalThis.fetch=async()=>new Response(null,{status:401});await assert.rejects(()=>authenticatedFetch(request('interndev_refresh=revoked-test'),'/auth/me'),SessionExpired);globalThis.fetch=async()=>{throw new Error('offline');};const response=await proxy(request('interndev_access=valid'));assert.equal(response.status,503);assert.equal(response.headers.get('set-cookie'),null);});
test('project mutations reject cross-origin and invalid payloads',async()=>{assert.equal((await projectProxy(request('','POST',{name:'ok'},'https://elsewhere.example'))).status,403);assert.equal((await projectProxy(request('','POST',{name:' '}))).status,400);assert.equal((await projectProxy(request('','DELETE'),'-1')).status,400);});
test('project API denies unauthenticated reads and mutations',async()=>{assert.equal((await projectProxy(request())).status,401);assert.equal((await projectProxy(request('','POST',encrypted))).status,401);});
test('project proxy preserves API method, user bearer token and body',async()=>{globalThis.fetch=async(url,init)=>{assert.ok(url.endsWith('/projects/update/7'));assert.equal(init.method,'POST');assert.equal(init.headers.Authorization,'Bearer valid');assert.deepEqual(JSON.parse(init.body),encrypted);return Response.json({id:7,name:'Portfolio'});};assert.equal((await projectProxy(request('interndev_access=valid','PATCH',encrypted),'7')).status,200);});
test('logout revokes refresh before clearing browser cookies',async()=>{globalThis.fetch=async(url,init)=>{assert.ok(url.endsWith('/auth/logout'));assert.equal(JSON.parse(init.body).refresh_token,'logout-token');return Response.json({message:'Logged out'});};const response=await logout(request('interndev_refresh=logout-token','POST'));assert.equal(response.status,200);assert.match(response.headers.get('set-cookie'),/Max-Age=0/);});

test('Docker origin check uses public Host instead of internal bind address',()=>{
 for (const host of ['localhost:3000','127.0.0.1:3000']) {
  const req=new NextRequest('http://0.0.0.0:3000/api/projects',{headers:{host,origin:`http://${host}`}});
  assert.equal(sameOrigin(req),true);
 }
});
test('origin check rejects foreign origins, wrong ports, opaque and malformed origins',()=>{
 for(const origin of ['https://attacker.example','http://localhost:3001','null','invalid','http://localhost:3000/path']) {
  assert.equal(sameOrigin(new NextRequest('http://0.0.0.0:3000/api/projects',{headers:{host:'localhost:3000',origin}})),false);
 }
});
test('configured public origin supports HTTPS termination without trusting forwarded hosts',()=>{
 const previous=process.env.APP_ORIGIN;
 try {
  process.env.APP_ORIGIN='https://interndev.example';
  assert.equal(sameOrigin(new NextRequest('http://0.0.0.0:3000/api/projects',{headers:{host:'frontend:3000',origin:'https://interndev.example'}})),true);
  assert.equal(sameOrigin(new NextRequest('http://0.0.0.0:3000/api/projects',{headers:{host:'attacker.example',origin:'https://attacker.example','x-forwarded-host':'attacker.example'}})),false);
 } finally { if(previous === undefined) delete process.env.APP_ORIGIN; else process.env.APP_ORIGIN=previous; }
});
test('Docker create request passes origin validation and reaches authentication',async()=>{
 const req=new NextRequest('http://0.0.0.0:3000/api/projects',{method:'POST',headers:{host:'localhost:3000',origin:'http://localhost:3000','Content-Type':'application/json'},body:JSON.stringify(encrypted)});
 assert.equal((await projectProxy(req)).status,401);
});

const {noteProxy}=require('../lib/server/notes.ts');
test('notes proxy denies anonymous access and cross-site writes',async()=>{
 assert.equal((await noteProxy(request())).status,401);
 assert.equal((await noteProxy(request('','POST',encrypted,'https://attacker.example'))).status,403);
});
test('notes validates title, content, project and pagination',async()=>{
 for(const data of [{title:' ',content:''},{title:'x'.repeat(201),content:''},{title:'Note',content:'x'.repeat(50001)},{title:'Note',content:'',project_id:-1},{title:'Note',content:null}])assert.equal((await noteProxy(request('','POST',data))).status,400);
 for(const query of ['offset=-1','project_id=oops','project_id=1&free=true'])assert.equal((await noteProxy(new NextRequest(`http://localhost/api/notes?${query}`))).status,400);
 assert.equal((await noteProxy(request(),'-1')).status,400);
});
test('notes list forwards project and personal filters',async()=>{
 for(const query of ['project_id=12','free=true']){
  globalThis.fetch=async(url,init)=>{assert.ok(url.includes(query));assert.equal(init.headers.Authorization,'Bearer valid');return Response.json([]);};
  assert.equal((await noteProxy(new NextRequest(`http://localhost/api/notes?${query}`,{headers:{cookie:'interndev_access=valid'}}))).status,200);
 }
});
test('notes create and edit preserve plain text and project association',async()=>{
 for(const [method,id,path] of [['POST',undefined,'/notes/create'],['PATCH','7','/notes/7']]){
  globalThis.fetch=async(url,init)=>{assert.ok(url.endsWith(path));assert.equal(init.method,'POST');assert.deepEqual(JSON.parse(init.body),{...encrypted,project_id:12});return Response.json({id:7});};
  assert.equal((await noteProxy(request('interndev_access=valid',method,{...encrypted,project_id:12}),id)).status,200);
 }
});
test('notes delete handles empty response and safe not-found errors',async()=>{
 globalThis.fetch=async(url,init)=>{assert.ok(url.endsWith('/notes/7'));assert.equal(init.method,'DELETE');return new Response(null,{status:204});};
 assert.equal((await noteProxy(request('interndev_access=valid','DELETE'),'7')).status,204);
 globalThis.fetch=async()=>Response.json({detail:'internal details'},{status:404});
 const response=await noteProxy(request('interndev_access=valid'),'7');assert.equal(response.status,404);assert.deepEqual(await response.json(),{error:'Item not found.'});
});
test('encrypted note writes reject plaintext fields and preserve opaque payloads',async()=>{
 globalThis.fetch=async(url,init)=>{assert.deepEqual(JSON.parse(init.body),encrypted);return Response.json({id:7});};
 assert.equal((await noteProxy(request('interndev_access=valid','PATCH',encrypted),'7')).status,200);
 assert.equal((await noteProxy(request('','POST',{...encrypted,title:'plaintext'}))).status,400);
});

const {credentialProxy}=require('../lib/server/credentials.ts');
const credentialCreate={owner_id:1,crypto_id:encrypted.crypto_id,payload:encrypted.payload,encryption_version:1,project_id:12};
test('credentials proxy protects pages, rejects anonymous reads and foreign writes',async()=>{
 assert.equal((await proxy(new NextRequest('http://localhost/credentials'))).status,307);
 assert.equal((await credentialProxy(request())).status,401);
 assert.equal((await credentialProxy(request('','POST',credentialCreate,'https://attacker.example'))).status,403);
});
test('credentials forwards strict encrypted contracts and native PATCH, reveal and delete',async()=>{
 for(const [method,id,reveal,body,ending] of [['POST',undefined,false,credentialCreate,'/credentials/create'],['PATCH','7',false,{owner_id:1,payload:encrypted.payload,encryption_version:1,expected_revision:1,project_id:null},'/credentials/7'],['POST','7',true,undefined,'/credentials/7/reveal'],['DELETE','7',false,undefined,'/credentials/7']]){
  globalThis.fetch=async(url,init)=>{assert.ok(url.endsWith(ending));assert.equal(init.method,method);assert.equal(init.headers.Authorization,'Bearer valid');if(body)assert.deepEqual(JSON.parse(init.body),body);return method==='DELETE'?new Response(null,{status:204}):Response.json({id:7});};
  assert.equal((await credentialProxy(request('interndev_access=valid',method,body),id,reveal)).status,method==='DELETE'?204:200);
 }
});
test('credential proxy enforces size, UUID, revision, metadata and query bounds',async()=>{
 for(const body of [{...credentialCreate,secret:'plaintext'},{...credentialCreate,payload:'A'.repeat(90001)},{...credentialCreate,crypto_id:'not-uuid'},{...credentialCreate,project_id:2147483648},{...credentialCreate,expected_revision:0}])assert.equal((await credentialProxy(request('','POST',body))).status,400);
 assert.equal((await credentialProxy(request('','PATCH',{...credentialCreate,expected_revision:1}),'7')).status,400);
 for(const query of ['project_id=1&free=true','offset=-1','project_id=2147483648'])assert.equal((await credentialProxy(new NextRequest(`http://localhost/api/credentials?${query}`))).status,400);
 globalThis.fetch=async()=>Response.json({detail:'database internal'},{status:409});
 const response=await credentialProxy(request('interndev_access=valid'),'7');assert.equal(response.status,409);assert.ok(!(await response.text()).includes('database internal'));
});
test('credential list forwards project scope and pagination',async()=>{
 globalThis.fetch=async(url)=>{assert.ok(url.endsWith('/credentials/?limit=20&offset=20&project_id=12'));return Response.json([]);};
 assert.equal((await credentialProxy(new NextRequest('http://localhost/api/credentials?offset=20&project_id=12',{headers:{cookie:'interndev_access=valid'}}))).status,200);
});
