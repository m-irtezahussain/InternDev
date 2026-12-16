import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
const require = createRequire(import.meta.url);
async function load(path) {
 const source = readFileSync(new URL(path, import.meta.url), 'utf8').replace('"next/server"', JSON.stringify(pathToFileURL(require.resolve('next/server.js')).href));
 const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
 return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}
const { POST } = await load('../app/api/auth/[mode]/route.ts');
const { submitAuth } = await load('../lib/auth.ts');
const original = globalThis.fetch;
afterEach(() => { globalThis.fetch = original; });
const request = (body) => new Request('http://localhost/api/auth/login', { method: 'POST', body: JSON.stringify(body) });
const context = (mode) => ({ params: Promise.resolve({mode}) });
test('rejects unknown routes', async () => assert.equal((await POST(request({}), context('unknown'))).status, 404));
test('rejects invalid payloads without contacting backend', async () => {
 globalThis.fetch = () => { throw new Error('must not fetch'); };
 for (const payload of [null, {}, {email: 42, password:'abc'}, {email:'a@b.com',password:'x'.repeat(181)}]) assert.equal((await POST(request(payload), context('login'))).status, 400);
});
test('rejects short signup passwords and blank names', async () => {
 for (const payload of [{name:'Alex',email:'a@b.com',password:'short'}, {name:' ',email:'a@b.com',password:'longenough'}]) assert.equal((await POST(request(payload),context('signup'))).status,400);
});
test('normalizes signup data and does not return personal information', async () => {
 globalThis.fetch = async (url, options) => { assert.ok(url.endsWith('/auth/register')); assert.deepEqual(JSON.parse(options.body),{email:'alex@example.com',password:'password123',name:'Alex'}); return Response.json({id:1,email:'alex@example.com'}); };
 const response = await POST(request({name:' Alex ',email:' Alex@Example.com ',password:'password123'}),context('signup'));
 assert.equal(response.status,200); assert.deepEqual(await response.json(),{success:true});
});
test('login stores tokens only in HTTP-only cookies', async () => {
 globalThis.fetch = async () => Response.json({token:'test-access',refresh_token:'test-refresh',expires_in:1800});
 const response=await POST(request({email:'a@b.com',password:'password123'}),context('login'));
 assert.equal(response.status,200); assert.match(response.headers.get('set-cookie'),/HttpOnly/i); assert.match(response.headers.get('set-cookie'),/SameSite=lax/i); assert.deepEqual(await response.json(),{success:true});
});
test('maps invalid credentials to unauthorized', async () => { globalThis.fetch=async()=>Response.json({detail:'internal'}, {status:400}); assert.equal((await POST(request({email:'a@b.com',password:'bad'}),context('login'))).status,401); });
test('network failures return a safe retryable error', async()=>{ globalThis.fetch=async()=>{throw new Error('private connection details')}; const response=await POST(request({email:'a@b.com',password:'password123'}),context('login')); assert.equal(response.status,502); assert.deepEqual(await response.json(),{error:'Service unavailable'}); });
test('client surfaces credential errors and accepts successful responses', async()=>{ globalThis.fetch=async()=>new Response(null,{status:401}); await assert.rejects(()=>submitAuth('login',{email:'a@b.com',password:'bad'}),/don’t match/); globalThis.fetch=async()=>Response.json({success:true}); await submitAuth('signup',{name:'Alex',email:'a@b.com',password:'password123'}); });
