import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {JSDOM} from 'jsdom';
const require=createRequire(import.meta.url),base=path.resolve(import.meta.dirname,'..');
require.extensions['.ts']=require.extensions['.tsx']=(module,filename)=>{const source=readFileSync(filename,'utf8').replaceAll(/from "@\/([^\"]+)"/g,(_,name)=>`from ${JSON.stringify(path.join(base,name))}`);module._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);};
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost:3000',pretendToBeVisual:true});
for(const key of ['KeyboardEvent','NodeFilter','HTMLButtonElement','HTMLTextAreaElement','FocusEvent','window','document','navigator','HTMLElement','Element','Node','MutationObserver','HTMLFormElement','HTMLInputElement','HTMLSelectElement','DocumentFragment','CustomEvent','Event','FormData','getComputedStyle'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.self=window;
HTMLElement.prototype.scrollIntoView=function(){};
window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{act:reactAct}=React,{createRoot}=require('react-dom/client'),{renderToStaticMarkup}=require('react-dom/server');
async function act(callback){try{return await reactAct(callback);}catch(error){throw error.errors?.[0]||error;}}
const {AppRouterContext}=require('next/dist/shared/lib/app-router-context.shared-runtime.js');
const {PathnameContext}=require('next/dist/shared/lib/hooks-client-context.shared-runtime.js');
const {AuthForm}=require('../components/auth/auth-form.tsx');
const {WorkspaceShell}=require('../components/projects/workspace-shell.tsx');
const {LoadingRegion,PendingContent,RouteLoading}=require('../components/shared/loading-state.tsx');
const {unlockVault,lockVault}=require('../lib/vault/memory.ts');
globalThis.BroadcastChannel=undefined;
async function waitFor(check){for(let i=0;i<300&&!check();i++)await new Promise(resolve=>setTimeout(resolve,10));assert.ok(check(),'async operation started');}
function fill(form){form.querySelector('[name=email]').value='test@example.com';form.querySelector('[name=password]').value='a long master password';const name=form.querySelector('[name=name]');if(name)name.value='Test';const confirm=form.querySelector('[name=confirm]');if(confirm)confirm.value='a long master password';}
const originalFetch=globalThis.fetch;after(()=>{globalThis.fetch=originalFetch;dom.window.close();});
async function mount(child,router={replace(){},refresh(){}},pathname='/projects'){
 const container=document.createElement('div');document.body.append(container);const root=createRoot(container);
 const tree=path=>React.createElement(AppRouterContext.Provider,{value:router},React.createElement(PathnameContext.Provider,{value:path},child));
 try{await act(async()=>root.render(tree(pathname)));}catch(error){throw error.errors?.[0]||error;}
 return{container,async navigate(path){await act(async()=>root.render(tree(path)));},async close(){await act(async()=>root.unmount());container.remove();}};
}
test('shared busy state has one accessible status and a decorative reduced-motion spinner',()=>{const html=renderToStaticMarkup(React.createElement(PendingContent,{label:'Saving project…'}));assert.equal((html.match(/role="status"/g)||[]).length,1);assert.ok(html.includes('Saving project…'));assert.ok(html.includes('data-slot="spinner"'));assert.ok(html.includes('aria-hidden="true"'));assert.ok(html.includes('motion-reduce:animate-none'));});
test('list/editor loading regions preserve skeleton layouts and announce busy state',()=>{for(const kind of ['list','editor']){const html=renderToStaticMarkup(React.createElement(LoadingRegion,{label:'Loading data',kind}));assert.ok(html.includes('aria-busy="true"'));assert.ok(html.includes('data-slot="skeleton"'));assert.ok(html.includes('Loading data'));assert.ok(!html.includes('data-slot="spinner"'));}const html=renderToStaticMarkup(React.createElement(RouteLoading,{label:'Opening projects'}));assert.ok(html.includes('data-slot="frame"'));assert.ok(html.includes('Opening projects'));});
for(const mode of ['login','signup'])test(`${mode} shows pending loader, rejects repeated submit, and recovers from failure`,async()=>{
 let resolve;let requests=0;globalThis.fetch=()=>{requests++;return new Promise(done=>{resolve=done;});};
 const ui=await mount(React.createElement(AuthForm,{mode}));const form=ui.container.querySelector('form');fill(form);
 await act(async()=>{form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>!!resolve);});
 const submit=ui.container.querySelector('button[type="submit"]');assert.equal(submit.disabled,true);assert.equal(form.getAttribute('aria-busy'),'true');assert.ok(submit.querySelector('[data-slot="spinner"]'));
 await act(async()=>form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));assert.equal(requests,1);
 await act(async()=>resolve(Response.json({error:'failure'},{status:503})));assert.equal(submit.disabled,false);assert.equal(submit.querySelector('[data-slot="spinner"]'),null);assert.ok(ui.container.querySelector('[role="alert"]'));await ui.close();
});
test('signup success shows recovery confirmation after pending feedback',async()=>{let resolve;globalThis.fetch=()=>new Promise(done=>{resolve=done;});const ui=await mount(React.createElement(AuthForm,{mode:'signup'}));const form=ui.container.querySelector('form');fill(form);await act(async()=>{form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>!!resolve);});await act(async()=>resolve(Response.json({success:true})));assert.equal(ui.container.querySelector('form'),null);assert.equal(ui.container.querySelector('[data-slot="spinner"]'),null);assert.ok(ui.container.querySelector('#recovery-key'));assert.equal(ui.container.querySelector('input[type=checkbox]').checked,false);await ui.close();});
test('logout remains busy until completion and recovers on error',async()=>{let resolve;let calls=0;unlockVault(1,new Uint8Array(32));globalThis.fetch=(url)=>{if(url==='/api/auth/logout'){calls++;return new Promise(done=>{resolve=done;});}if(url.includes('/legacy'))return Promise.resolve(Response.json([]));return Promise.resolve(Response.json({owner_id:1,vault_version:1,remaining:0}));};const ui=await mount(React.createElement(WorkspaceShell,null,'Content'));const button=[...ui.container.querySelectorAll('button')].find(b=>b.textContent==='Log out');await act(async()=>button.click());assert.equal(button.disabled,true);assert.equal(button.getAttribute('aria-busy'),'true');assert.ok(button.querySelector('[data-slot="spinner"]'));await act(async()=>button.click());assert.equal(calls,1);await act(async()=>resolve(new Response(null,{status:503})));assert.equal(button.disabled,false);assert.ok(ui.container.textContent.includes('Couldn’t log out'));await ui.close();lockVault(false);});

test('sidebar follows route changes and leaves inactive actions available for hover',async()=>{
 unlockVault(1,new Uint8Array(32));globalThis.fetch=url=>Promise.resolve(Response.json(url.includes('/legacy')?[]:{owner_id:1,vault_version:1,remaining:0}));
 const ui=await mount(React.createElement(WorkspaceShell,{section:'Projects'},'Content'));
 const projects=()=>ui.container.querySelector('[data-sidebar="menu-button"][href="/projects"]');
 const notes=()=>ui.container.querySelector('[data-sidebar="menu-button"][href="/notes"]');
 assert.equal(projects().getAttribute('aria-current'),'page');assert.equal(projects().getAttribute('data-active'),'true');assert.equal(notes().hasAttribute('data-active'),false);
 for(const path of ['/notes','/notes/new','/notes/27']){
  await ui.navigate(path);assert.equal(notes().getAttribute('aria-current'),'page');assert.equal(notes().getAttribute('data-active'),'true');assert.equal(projects().hasAttribute('data-active'),false);assert.equal(projects().hasAttribute('aria-current'),false);assert.ok(ui.container.textContent.includes('Workspace / Notes'));
 }
 await ui.navigate('/credentials');const credentials=ui.container.querySelector('[data-sidebar="menu-button"][href="/credentials"]');assert.equal(credentials.getAttribute('aria-current'),'page');assert.equal(credentials.getAttribute('data-active'),'true');assert.equal(notes().hasAttribute('data-active'),false);assert.ok(ui.container.textContent.includes('Workspace / Credentials'));
 await ui.navigate('/projects/12');assert.equal(projects().getAttribute('aria-current'),'page');assert.equal(notes().hasAttribute('data-active'),false);
 await ui.navigate('/notes-other');assert.equal(notes().hasAttribute('data-active'),false);assert.equal(projects().hasAttribute('data-active'),false);
 for(const button of ui.container.querySelectorAll('[data-sidebar="menu-button"]')){
  assert.ok(button.className.includes('hover:bg-sidebar-accent'));assert.ok(button.className.includes('hover:text-sidebar-accent-foreground'));
  if(button.tagName==='BUTTON')assert.equal(button.hasAttribute('data-active'),false);
 }
 await ui.close();lockVault(false);
});

const {CredentialRow}=require('../components/credentials/credential-row.tsx');
const {CredentialsScreen}=require('../components/credentials/credentials-screen.tsx');
const cryptoApi=require('../lib/vault/crypto.ts');
const credential={id:91,user_id:1,crypto_id:'08d2f4be-6a4c-4aa5-bcaa-c4568b61c328',name:'Service token',username:'developer',secret:'private-value',url:'',notes:'',revision:1,project_id:null};
test('credential reveal stays masked while pending, blocks duplicates and hides on blur',async()=>{
 unlockVault(1,new Uint8Array(32));let resolve,calls=0;
 globalThis.fetch=()=>{calls++;return new Promise(done=>{resolve=done;});};
 const ui=await mount(React.createElement(CredentialRow,{credential,onEdit(){},onDelete(){},handleError:e=>e.message}));
 assert.ok(!ui.container.textContent.includes(credential.secret));
 const reveal=[...ui.container.querySelectorAll('button')].find(b=>b.textContent==='Reveal');
 await act(async()=>reveal.click());assert.equal(reveal.disabled,true);assert.ok(!ui.container.textContent.includes(credential.secret));
 await act(async()=>reveal.click());assert.equal(calls,1);
 await act(async()=>resolve(Response.json({last_revealed_at:'2026-01-01'})));assert.ok(ui.container.textContent.includes(credential.secret));
 await act(async()=>window.dispatchEvent(new window.Event('blur')));assert.ok(!ui.container.textContent.includes(credential.secret));
 await ui.close();lockVault(false);
});
test('credential reveal failure stays masked and an interrupted reveal cannot expose the secret',async()=>{
 unlockVault(1,new Uint8Array(32));let resolve;
 globalThis.fetch=()=>Promise.resolve(Response.json({error:'Please retry'},{status:503}));
 const ui=await mount(React.createElement(CredentialRow,{credential,onEdit(){},onDelete(){},handleError:e=>e.message}));
 const reveal=()=>[...ui.container.querySelectorAll('button')].find(b=>b.textContent==='Reveal');
 await act(async()=>reveal().click());assert.ok(ui.container.querySelector('[role=alert]'));assert.ok(!ui.container.textContent.includes(credential.secret));
 globalThis.fetch=()=>new Promise(done=>{resolve=done;});
 await act(async()=>reveal().click());await act(async()=>window.dispatchEvent(new window.Event('blur')));
 await act(async()=>resolve(Response.json({last_revealed_at:'2026-01-01'})));assert.ok(!ui.container.textContent.includes(credential.secret));
 await ui.close();lockVault(false);
});
test('credential list retries failure, creates encrypted project-scoped items and confirms deletion',async()=>{
 const key=await cryptoApi.randomKey();unlockVault(1,key);let fail=true,stored=[],writes=0,deletes=0;
 globalThis.fetch=async(url,init)=>{
  if(url.startsWith('/api/projects'))return Response.json([]);
  if(init?.method==='POST'){
   writes++;const data=JSON.parse(init.body);assert.equal(data.project_id,12);assert.ok(!init.body.includes('private-value'));assert.ok(!init.body.includes('GitHub'));
   const value={id:credential.id,user_id:1,revision:1,last_revealed_at:null,crypto_id:data.crypto_id,payload:data.payload,encryption_version:1,created_at:'2026-01-01',updated_at:'2026-01-01',project_id:12};stored=[value];return Response.json(value);
  }
  if(init?.method==='DELETE'){deletes++;stored=[];return new Response(null,{status:204});}
  assert.ok(url.includes('project_id=12'));return fail?Response.json({error:'Unavailable'},{status:503}):Response.json(stored);
 };
 const ui=await mount(React.createElement(CredentialsScreen,{project:12}));
 assert.ok(ui.container.querySelector('[role=alert]'));
 fail=false;await act(async()=>[...ui.container.querySelectorAll('button')].find(b=>b.textContent==='Retry').click());
 assert.ok(ui.container.textContent.includes('Keep your credentials together'));
 await act(async()=>[...ui.container.querySelectorAll('button')].find(b=>b.textContent==='Add credential').click());
 const form=document.querySelector('[role=dialog] form');assert.ok(form);assert.equal(form.querySelector('[name=secret]').type,'password');
 assert.ok(form.querySelector('label[for=credential-platform]'));assert.ok(form.querySelector('#credential-platform').textContent.includes('Not specified'));
 await act(async()=>form.querySelector('#credential-platform').dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})));
 const githubOption=[...document.querySelectorAll('[role=option]')].find(option=>option.textContent==='GitHub');assert.ok(githubOption);assert.ok(githubOption.querySelector('img[src="/platforms/github.svg"]'));
 await act(async()=>githubOption.click());
 form.querySelector('[name=name]').value='Service token';form.querySelector('[name=secret]').value='private-value';
 await act(async()=>{form.dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>writes===1);});
 assert.ok(document.querySelector('[role=dialog]')===null);assert.ok(ui.container.textContent.includes('Service token'));assert.ok(ui.container.textContent.includes('GitHub'));assert.ok(!ui.container.textContent.includes('private-value'));
 await act(async()=>ui.container.querySelector('[aria-label="Edit Service token"]').click());
 assert.ok(document.querySelector('[role=dialog] #credential-platform').textContent.includes('GitHub'));
 assert.ok(document.querySelector('[role=dialog] #credential-platform img[src="/platforms/github.svg"]'));
 await act(async()=>[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent==='Cancel').click());
 await act(async()=>ui.container.querySelector('[aria-label="Delete Service token"]').click());
 const confirm=[...document.querySelectorAll('[role=alertdialog] button')].find(b=>b.textContent==='Delete credential');assert.ok(confirm);
 await act(async()=>confirm.click());assert.equal(deletes,1);assert.ok(ui.container.textContent.includes('Keep your credentials together'));
 await ui.close();lockVault(false);
});

const {PlatformSelect,credentialPlatforms}=require('../components/credentials/platform-select.tsx');
function PlatformHarness({initial}){const [value,setValue]=React.useState(initial);return React.createElement(PlatformSelect,{value,onValueChange:setValue});}
test('platform dropdown preserves custom names and supports clearing and selecting a logo platform',async()=>{
 const ui=await mount(React.createElement(PlatformHarness,{initial:'Internal developer portal'}));
 assert.equal(ui.container.querySelector('#credential-custom-platform').value,'Internal developer portal');
 assert.ok(ui.container.querySelector('#credential-platform').textContent.includes('Internal developer portal'));
 async function choose(name){
  await act(async()=>ui.container.querySelector('#credential-platform').dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true})));
  const option=[...document.querySelectorAll('[role=option]')].find(option=>option.textContent===name);assert.ok(option);
  await act(async()=>option.click());
 }
 await choose('AWS');assert.ok(ui.container.querySelector('#credential-platform img[src="/platforms/aws.svg"]'));assert.ok(ui.container.querySelector('#credential-custom-platform')===null);
 await choose('Not specified');assert.ok(ui.container.querySelector('#credential-platform').textContent.includes('Not specified'));
 await choose('Other platform');assert.equal(ui.container.querySelector('#credential-custom-platform').value,'');
 await ui.close();
});
test('every platform logo is a local passive SVG with its license included',()=>{
 for(const platform of credentialPlatforms){
  const svg=readFileSync(path.join(base,'public/platforms',platform.logo+'.svg'),'utf8');
  assert.ok(svg.includes('<svg'));assert.ok(!/<script|<foreignObject|\bon\w+\s*=|(?:href|src)\s*=\s*["']https?:/i.test(svg));
 }
 assert.ok(readFileSync(path.join(base,'public/platforms/LICENSE.txt'),'utf8').includes('MIT'));
});
