import {test,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const require=createRequire(import.meta.url),root=path.resolve(import.meta.dirname,'..');
require.extensions['.ts']=(module,filename)=>{const source=readFileSync(filename,'utf8').replaceAll(/from "@\/([^\"]+)"/g,(_,name)=>`from ${JSON.stringify(path.join(root,name))}`);module._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,filename);};
// Isolated client simulation; these modules are never invoked by production server code.
globalThis.window={};globalThis.BroadcastChannel=undefined;
const cryptoApi=require('../lib/vault/crypto.ts');
const {unlockVault,lockVault,activeVault}=require('../lib/vault/memory.ts');
const {registerEncrypted,loginEncrypted,setupExisting,migrateVault,recoverVault}=require('../lib/vault/client.ts');
const {saveNote,getNote}=require('../lib/notes.ts');
const {saveProject}=require('../lib/projects.ts');
const originalFetch=globalThis.fetch;
afterEach(()=>{globalThis.fetch=originalFetch;lockVault(false);});
const owner=7,id='08d2f4be-6a4c-4aa5-bcaa-c4568b61c328';
const note={title:'Private title',content:'Secret note content',content_format:'plain'};
const item=(payload,cryptoId=id)=>({id:9,user_id:owner,crypto_id:cryptoId,payload,encryption_version:1,revision:1,project_id:null,created_at:'2026-01-01',updated_at:'2026-01-01'});
test('library round trip, randomized nonces, and context binding',async()=>{
 const key=await cryptoApi.randomKey();const first=await cryptoApi.encryptItem(key,owner,'notes',id,note),second=await cryptoApi.encryptItem(key,owner,'notes',id,note);
 assert.notEqual(first,second);assert.deepEqual(await cryptoApi.decryptItem(key,owner,'notes',id,first),note);
 for(const [who,kind,identity] of [[owner+1,'notes',id],[owner,'projects',id],[owner,'notes','other-id']])await assert.rejects(()=>cryptoApi.decryptItem(key,who,kind,identity,first));
 const data=await cryptoApi.decode(first);data[data.length-1]^=1;
 const modified=await cryptoApi.encode(data);await assert.rejects(()=>cryptoApi.decryptItem(key,owner,'notes',id,modified));key.fill(0);
});
test('master password and recovery both unwrap the same vault; derived auth is distinct',async()=>{
 const created=await cryptoApi.createMaterial('a long master password');
 assert.equal(created.material.salt.length,22);assert.equal(created.material.wrapped_vault_key.length,96);
 const keys=await cryptoApi.derive('a long master password',created.material.salt);assert.equal(keys.auth_key,created.material.auth_key);
 const restored=await cryptoApi.unwrapKey(created.material.wrapped_vault_key,keys.wrap,'password');assert.deepEqual(restored,created.vault);
 const recovery=await cryptoApi.decode(created.recoveryKey,32);assert.notEqual(await cryptoApi.recoveryCredential(recovery),created.recoveryKey);
 assert.deepEqual(await cryptoApi.unwrapKey(created.material.recovery_wrapped_key,recovery,'recovery'),created.vault);
 const wrong=await cryptoApi.derive('wrong password',created.material.salt);await assert.rejects(()=>cryptoApi.unwrapKey(created.material.wrapped_vault_key,wrong.wrap,'password'));
 for(const key of [created.vault,keys.wrap,restored,recovery,wrong.wrap])key.fill(0);
});
test('signup sends derived credentials and wrapped keys, never master or recovery key',async()=>{
 let sent;globalThis.fetch=async(url,init)=>{assert.equal(url,'/api/auth/signup');sent=JSON.parse(init.body);return Response.json({success:true});};
 const password='new account master pass';const recovery=await registerEncrypted('Test','test@example.com',password);
 assert.equal(sent.password,undefined);assert.equal(sent.auth_key.length,43);assert.ok(!JSON.stringify(sent).includes(password));assert.ok(!JSON.stringify(sent).includes(recovery));assert.equal(sent.recovery_auth.length,43);
});
test('project and note writes send ciphertext-only payloads and decrypt responses locally',async()=>{
 const key=await cryptoApi.randomKey();unlockVault(owner,key);
 globalThis.fetch=async(url,init)=>{const sent=JSON.parse(init.body);assert.deepEqual(Object.keys(sent).sort(),['owner_id','crypto_id','payload','encryption_version','expected_revision',...(url.includes('notes')?['project_id']:[])].sort());assert.equal(sent.owner_id,owner);assert.ok(!init.body.includes('Private'));return Response.json(item(sent.payload,sent.crypto_id));};
 const saved=await saveNote({...note,project_id:null,crypto_id:id});assert.equal(saved.title,note.title);assert.equal(saved.content,note.content);
 const project=await saveProject({name:'Private project',description:'Private description'});assert.equal(project.name,'Private project');
});
test('legacy sign-in upgrades credentials once, then resumes client-side migration',async()=>{
 const s=await cryptoApi.sodium();const key=await cryptoApi.randomKey();unlockVault(owner,key);let encrypted=null,interrupted=true;
 globalThis.fetch=async(url,init)=>{
  if(url.includes('/legacy?kind=projects'))return Response.json([]);
  if(url.includes('/legacy?kind=notes'))return Response.json(encrypted?[]:[{id:9,user_id:owner,crypto_id:id,revision:0,project_id:null,title:note.title,content:note.content,content_format:'plain'}]);
  if(url.includes('/migrate/notes/9')){if(interrupted){interrupted=false;throw new Error('offline');}const body=JSON.parse(init.body);assert.equal(body.title,undefined);encrypted=body.payload;return Response.json(item(encrypted));}
  throw new Error('Unexpected request');
 };
 await assert.rejects(()=>migrateVault(()=>{}),/offline/);const counts=[];await migrateVault(n=>counts.push(n));assert.deepEqual(counts,[1]);assert.deepEqual(await cryptoApi.decryptItem(key,owner,'notes',id,encrypted),note);s.memzero(key);
});
test('legacy login sends the old password only to login, then installs derived auth',async()=>{
 let material,credential;globalThis.fetch=async(url,init)=>{
  if(url.endsWith('/parameters'))return Response.json({legacy:true,salt:'unused',vault_version:1});
  if(url==='/api/auth/login'){credential=JSON.parse(init.body);return Response.json({success:true,owner_id:owner});}
  if(url==='/api/vault/status')return Response.json({owner_id:owner,email:'test@example.com',vault_version:0,remaining:1});
  if(url==='/api/vault/setup'){material=JSON.parse(init.body);return Response.json({success:true});}
  throw new Error('Unexpected request');
 };
 await loginEncrypted('test@example.com','existing-password',true);assert.equal(material,undefined);const recovery=await setupExisting('a brand new master password','existing-password');assert.equal(credential.password,'existing-password');assert.equal(material.password,undefined);assert.equal(material.auth_key.length,43);assert.equal(recovery.length,43);assert.equal(activeVault().owner,owner);
});
test('recovery resets wrapping and authentication without sending recovery key',async()=>{
 const created=await cryptoApi.createMaterial('old master password');let body;
 globalThis.fetch=async(url,init)=>{
  if(url.endsWith('/recovery-parameters'))return Response.json({recovery_wrapped_key:created.material.recovery_wrapped_key});
  if(url==='/api/auth/recover'){body=JSON.parse(init.body);return Response.json({success:true,owner_id:owner});}
  if(url==='/api/vault/status')return Response.json({owner_id:owner});throw new Error('Unexpected request');
 };
 const nextRecovery=await recoverVault('test@example.com',created.recoveryKey,'new master password');assert.notEqual(nextRecovery,created.recoveryKey);assert.ok(!JSON.stringify(body).includes(created.recoveryKey));assert.ok(!JSON.stringify(body).includes('new master password'));assert.deepEqual(activeVault().key,created.vault);created.vault.fill(0);
});
test('locked vault rejects reads and memory locking clears the key',async()=>{const key=await cryptoApi.randomKey();unlockVault(owner,key);lockVault(false);assert.ok(key.every(value=>value===0));assert.throws(()=>activeVault(),/Unlock/);globalThis.fetch=async()=>Response.json(item('A'.repeat(100)));await assert.rejects(()=>getNote(9),/Unlock/);});
test('server metadata cannot silently downgrade master-password login to plaintext',async()=>{
 let requests=0;globalThis.fetch=async(url)=>{requests++;assert.ok(url.endsWith('/parameters'));return Response.json({legacy:true,salt:'unused',vault_version:1});};
 await assert.rejects(()=>loginEncrypted('test@example.com','never send this master'),/old account/);assert.equal(requests,1);
});
test('a lost create response followed by edits updates the same encrypted note',async()=>{
 const key=await cryptoApi.randomKey();unlockVault(owner,key);const cryptoId=crypto.randomUUID();let payload=await cryptoApi.encryptItem(key,owner,'notes',cryptoId,note);let updates=0;
 globalThis.fetch=async(url,init)=>{if(init.method==='POST')return Response.json(item(payload,cryptoId));assert.equal(init.method,'PATCH');updates++;payload=JSON.parse(init.body).payload;return Response.json({...item(payload,cryptoId),revision:2});};
 const result=await saveNote({...note,title:'Newest title',project_id:null,crypto_id:cryptoId});assert.equal(result.id,9);assert.equal(result.title,'Newest title');assert.equal(updates,1);
});

const {saveCredential}=require('../lib/credentials.ts');
test('credentials use their own crypto context and strict encrypted create/update contracts',async()=>{
 const key=await cryptoApi.randomKey();unlockVault(owner,key);
 const identity=crypto.randomUUID(),fields={platform:'Private platform',name:'Private service token',username:'developer',secret:'sensitive-value',url:'https://service.example',notes:'Private context'};
 let stored,revision=0;
 globalThis.fetch=async(url,init)=>{
  const data=JSON.parse(init.body);assert.ok(!init.body.includes(fields.secret));assert.ok(!init.body.includes(fields.name));assert.ok(!init.body.includes(fields.platform));
  if(init.method==='POST'){assert.equal(data.crypto_id,identity);assert.equal(data.expected_revision,undefined);}else{assert.equal(data.crypto_id,undefined);assert.equal(data.expected_revision,1);}
  assert.equal(data.project_id,12);stored=data.payload;revision++;
  return Response.json({...item(stored,identity),revision,project_id:12,last_revealed_at:null});
 };
 const first=await saveCredential({...fields,project_id:12,crypto_id:identity});assert.equal(first.secret,fields.secret);assert.equal(first.platform,fields.platform);
 await assert.rejects(()=>cryptoApi.decryptItem(key,owner,'notes',identity,stored));
 const second=await saveCredential({...fields,name:'Renamed',project_id:12,crypto_id:identity},first.id);assert.equal(second.name,'Renamed');assert.equal(second.revision,2);
});
test('credentials validate required fields and UTF-8 size before sending',async()=>{
 let requests=0;globalThis.fetch=async()=>{requests++;throw new Error('should not send');};
 const fields={name:'Token',username:'',secret:'value',url:'',notes:'',project_id:null,crypto_id:crypto.randomUUID()};
 for(const data of [{...fields,name:' '},{...fields,platform:'x'.repeat(201)},{...fields,secret:''},{...fields,secret:'界'.repeat(16000),notes:'界'.repeat(16000)}])await assert.rejects(()=>saveCredential(data));
 assert.equal(requests,0);
});

test('older credentials without platform still decrypt and can be edited',async()=>{
 const {readItems}=require('../lib/vault/items.ts');
 const key=await cryptoApi.randomKey();unlockVault(owner,key);
 const cryptoId=crypto.randomUUID(),legacy={name:'Legacy credential',username:'dev',secret:'old-secret',url:'',notes:''};
 const payload=await cryptoApi.encryptItem(key,owner,'credentials',cryptoId,legacy);
 globalThis.fetch=async(url,init)=>{
  if(!init?.method)return Response.json([item(payload,cryptoId)]);
  const body=JSON.parse(init.body);assert.equal(init.method,'PATCH');assert.equal(body.platform,undefined);
  return Response.json({...item(body.payload,cryptoId),revision:2});
 };
 const [old]=await readItems('credentials','?offset=0');assert.equal(old.platform,undefined);assert.equal(old.secret,legacy.secret);
 const saved=await saveCredential({...old,platform:'GitHub',crypto_id:cryptoId},old.id);assert.equal(saved.platform,'GitHub');assert.equal(saved.secret,legacy.secret);
});
