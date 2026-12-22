import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {JSDOM} from 'jsdom';
const require=createRequire(import.meta.url),root=path.resolve(import.meta.dirname,'..');
require.extensions['.ts']=require.extensions['.tsx']=(module,filename)=>{
 const source=readFileSync(filename,'utf8').replaceAll(/from "@\/([^\"]+)"/g,(_,name)=>`from ${JSON.stringify(path.join(root,name))}`);
 module._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
};
const {NoteAutosave}=require('../lib/note-autosave.ts');
const {documentForNote,notePreview}=require('../lib/note-document.ts');
const input=(content)=>({title:'Note',content,content_format:'tiptap',project_id:null});
test('autosave coalesces typing and creates a new note only once',async()=>{
 const calls=[];let finish;const first=new Promise(resolve=>{finish=resolve;});
 const queue=new NoteAutosave(input('initial'),undefined,async(data,id)=>{calls.push([data,id]);if(calls.length===1)await first;return {id:42};},60000);
 queue.update(input('one'));const saving=queue.flush();await Promise.resolve();queue.update(input('two'));queue.update(input('latest'));finish();assert.equal(await saving,true);
 assert.equal(calls.length,2);assert.equal(calls[0][1],undefined);assert.equal(calls[1][1],42);assert.equal(calls[1][0].content,'latest');assert.equal(queue.state.dirty,false);queue.dispose();
});
test('failed save retains the latest draft and retry uses the same note',async()=>{
 let fail=true;const calls=[];const queue=new NoteAutosave(input('old'),7,async(data,id)=>{calls.push([data,id]);if(fail)throw new Error('offline');return{id:7};},60000);
 queue.update(input('draft'));assert.equal(await queue.flush(),false);assert.equal(queue.state.dirty,true);assert.equal(queue.state.error,'offline');fail=false;assert.equal(await queue.flush(),true);assert.equal(calls[1][0].content,'draft');assert.equal(calls[1][1],7);queue.dispose();
});
test('autosave waits for typing to pause and does not create untouched blank notes',async()=>{
 let calls=0;const queue=new NoteAutosave(input('initial'),undefined,async()=>{calls++;return{id:3};},10);
 await queue.flush();assert.equal(calls,0);queue.update(input('edited'));await new Promise(resolve=>setTimeout(resolve,30));assert.equal(calls,1);assert.equal(queue.state.status,'saved');queue.dispose();
});
test('oversized content stays unsaved and explicit discard cancels pending work',async()=>{
 let calls=0;const queue=new NoteAutosave(input('old'),5,async()=>{calls++;return{id:5};},60000);
 queue.update(input('x'.repeat(200001)));assert.equal(await queue.flush(),false);assert.equal(calls,0);queue.discard();assert.equal(queue.state.dirty,false);queue.dispose();
});
test('legacy notes preserve newlines, blank lines and markup as literal text',()=>{
 const doc=documentForNote({content:'<script>not HTML</script>\n\nlast line'});assert.equal(doc.content.length,3);assert.equal(doc.content[0].content[0].text,'<script>not HTML</script>');assert.equal(doc.content[1].content,undefined);
 assert.equal(notePreview({content:'legacy text'}),'legacy text');assert.throws(()=>documentForNote({content_format:'tiptap',content:'broken JSON'}));
});
const dom=new JSDOM('<!doctype html><html><body></body></html>',{pretendToBeVisual:true,url:'http://localhost/notes/1'});
for(const key of ['window','document','navigator','HTMLElement','Element','Node','MutationObserver','getComputedStyle','HTMLFormElement','HTMLInputElement','HTMLSelectElement','DocumentFragment','CustomEvent','Event'])Object.defineProperty(globalThis,key,{value:dom.window[key],configurable:true,writable:true});
globalThis.requestAnimationFrame=dom.window.requestAnimationFrame.bind(dom.window);globalThis.cancelAnimationFrame=dom.window.cancelAnimationFrame.bind(dom.window);globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const {Editor}=require('@tiptap/core');
const {editorExtensions}=require('../components/notes/editor-extensions.ts');
const React=require('react');const {act}=React;const {createRoot}=require('react-dom/client');
const {EditorToolbar}=require('../components/notes/editor-toolbar.tsx');
after(()=>{dom.window.close();});
test('Tiptap formatting, size, color, checklists, undo and JSON round-trip work',()=>{
 const editor=new Editor({element:document.createElement('div'),extensions:editorExtensions(),content:documentForNote({content:'Legacy text'})});
 editor.commands.setTextSelection({from:1,to:12});editor.chain().toggleBold().toggleUnderline().setFontSize('24px').setColor('var(--note-ink-blue)').run();
 const doc=editor.getJSON();const marks=doc.content[0].content[0].marks;assert.ok(marks.some(mark=>mark.type==='bold'));assert.ok(marks.some(mark=>mark.type==='underline'));assert.ok(marks.some(mark=>mark.attrs?.fontSize==='24px'));assert.ok(marks.some(mark=>mark.attrs?.color==='var(--note-ink-blue)'));
 const restored=new Editor({element:document.createElement('div'),extensions:editorExtensions(),content:documentForNote({content_format:'tiptap',content:JSON.stringify(doc)})});assert.deepEqual(restored.getJSON(),doc);assert.equal(notePreview({content_format:'tiptap',content:JSON.stringify(doc)}),'Legacy text');
 editor.commands.toggleTaskList();assert.equal(editor.getJSON().content[0].type,'taskList');assert.ok(editor.commands.undo());editor.destroy();restored.destroy();
});
test('ReUI toolbar exposes formatting buttons and toggles bold on selected text',async()=>{
 const editor=new Editor({element:document.createElement('div'),extensions:editorExtensions(),content:documentForNote({content:'Format me'})});editor.commands.setTextSelection({from:1,to:10});
 const container=document.createElement('div');document.body.append(container);const root=createRoot(container);
 try { await act(async()=>root.render(React.createElement(EditorToolbar,{editor}))); } catch(error) { if(error.errors) throw error.errors[0]; throw error; }
 const bold=container.querySelector('[aria-label="Bold"]');assert.ok(bold);assert.equal(bold.getAttribute('aria-pressed'),'false');
 await act(async()=>bold.dispatchEvent(new window.MouseEvent('click',{bubbles:true})));
 assert.equal(editor.isActive('bold'),true);assert.equal(bold.getAttribute('aria-pressed'),'true');assert.ok(container.querySelector('[aria-label="Font size"]'));assert.ok(container.querySelector('[aria-label="Text color"]'));
 await act(async()=>root.unmount());editor.destroy();container.remove();
});
test('pasted formatting strips unsupported styles and fixes unsafe link attributes',()=>{
 const {cleanDocument}=require('../lib/note-document.ts');
 const doc=cleanDocument({type:'text',text:'paste',marks:[{type:'textStyle',attrs:{fontSize:'999px',color:'red'}},{type:'link',attrs:{href:'https://example.com',rel:'opener',class:'fixed'}},{type:'link',attrs:{href:'javascript:alert(1)'}}]});
 assert.deepEqual(doc.marks,[{type:'link',attrs:{href:'https://example.com',target:'_blank',rel:'noopener noreferrer',class:null}}]);
});
