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
const original=globalThis.fetch;
afterEach(()=>{globalThis.fetch=original;});
const request=(cookie='',method='GET',body,origin)=>new NextRequest('http://localhost/projects',{method,headers:{cookie,...(origin?{origin}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
test('protected pages redirect anonymous visitors and remove stale cookies',async()=>{const response=await proxy(request());assert.equal(response.status,307);assert.equal(response.headers.get('location'),'http://localhost/login');assert.match(response.headers.get('set-cookie'),/Max-Age=0/);});
test('valid access tokens are verified by backend, without refresh',async()=>{let count=0;globalThis.fetch=async(url,init)=>{count++;assert.equal(init.headers.Authorization,'Bearer valid');return Response.json({id:1});};const response=await proxy(request('interndev_access=valid'));assert.equal(response.headers.get('x-middleware-next'),'1');assert.equal(count,1);});
test('expired access rotates refresh and retries with fresh access token',async()=>{const calls=[];globalThis.fetch=async(url,init)=>{calls.push(url);if(url.endsWith('/auth/refresh'))return Response.json({token:'new-access',refresh_token:'new-refresh',expires_in:1800});if(init.headers.Authorization==='Bearer expired')return new Response(null,{status:401});assert.equal(init.headers.Authorization,'Bearer new-access');return Response.json([]);};const result=await authenticatedFetch(request('interndev_access=expired; interndev_refresh=rotate-test'),'/projects/projects');const response=result.apply(NextResponse.json([]));assert.equal(calls.length,3);assert.match(response.headers.get('set-cookie'),/new-refresh/);assert.match(response.headers.get('set-cookie'),/HttpOnly/);});
test('parallel rotations share one refresh request',async()=>{let rotations=0;globalThis.fetch=async(url)=>{if(url.endsWith('/auth/refresh')){rotations++;await new Promise(resolve=>setTimeout(resolve,5));return Response.json({token:'parallel-access',refresh_token:'parallel-refresh',expires_in:60});}return Response.json([]);};await Promise.all([1,2,3].map(()=>authenticatedFetch(request('interndev_refresh=parallel-test'),'/projects/projects')));assert.equal(rotations,1);});
test('revoked refresh ends session; network errors do not become authentication failures',async()=>{globalThis.fetch=async()=>new Response(null,{status:401});await assert.rejects(()=>authenticatedFetch(request('interndev_refresh=revoked-test'),'/auth/me'),SessionExpired);globalThis.fetch=async()=>{throw new Error('offline');};const response=await proxy(request('interndev_access=valid'));assert.equal(response.status,503);assert.equal(response.headers.get('set-cookie'),null);});
test('project mutations reject cross-origin and invalid payloads',async()=>{assert.equal((await projectProxy(request('','POST',{name:'ok'},'https://elsewhere.example'))).status,403);assert.equal((await projectProxy(request('','POST',{name:' '}))).status,400);assert.equal((await projectProxy(request('','DELETE'),'-1')).status,400);});
test('project API denies unauthenticated reads and mutations',async()=>{assert.equal((await projectProxy(request())).status,401);assert.equal((await projectProxy(request('','POST',{name:'Project'}))).status,401);});
test('project proxy preserves API method, user bearer token and body',async()=>{globalThis.fetch=async(url,init)=>{assert.ok(url.endsWith('/projects/update/7'));assert.equal(init.method,'POST');assert.equal(init.headers.Authorization,'Bearer valid');assert.deepEqual(JSON.parse(init.body),{name:'Portfolio',description:null});return Response.json({id:7,name:'Portfolio'});};assert.equal((await projectProxy(request('interndev_access=valid','PATCH',{name:' Portfolio '}),'7')).status,200);});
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
 const req=new NextRequest('http://0.0.0.0:3000/api/projects',{method:'POST',headers:{host:'localhost:3000',origin:'http://localhost:3000','Content-Type':'application/json'},body:JSON.stringify({name:'Origin regression'})});
 assert.equal((await projectProxy(req)).status,401);
});
