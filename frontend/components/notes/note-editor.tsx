"use client";
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import type { JSONContent } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Frame, FrameHeader, FrameTitle, FramePanel } from "@/components/reui/frame";
import { Alert, AlertDescription } from "@/components/reui/alert";
import { LoadingRegion, PendingContent } from "@/components/shared/loading-state";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { useNoteAutosave } from "@/hooks/use-note-autosave";
import { cleanDocument, documentForNote, EMPTY_DOCUMENT } from "@/lib/note-document";
import type { Note, NoteInput } from "@/lib/notes";
import { EditorToolbar } from "./editor-toolbar";
import { editorExtensions } from "./editor-extensions";
export function NoteEditor({note,project,onSavedId}:{note?:Note;project?:number;onSavedId?:(id:number)=>void}){
 const [initialDocument]=useState(()=>note?documentForNote(note):EMPTY_DOCUMENT);
 const initial:NoteInput=note?{title:note.title,content:note.content,content_format:note.content_format||"plain",project_id:note.project_id}:{title:"Untitled note",content:"",content_format:"plain",project_id:project||null};
 const {queue,state}=useNoteAutosave(initial,note?.id);
 const [title,setTitle]=useState(note?.title||"");const titleRef=useRef(title);
 const [navigating,setNavigating]=useState(false);
 const [leaving,setLeaving]=useState<string|null>(null);const [contentError,setContentError]=useState(false);
 const update=(document:JSONContent)=>{if(contentError)return;queue.update({title:titleRef.current.trim()||"Untitled note",content:JSON.stringify(cleanDocument(document)),content_format:"tiptap",project_id:note?.project_id??project??null});};
 const editor=useEditor({extensions:editorExtensions(),content:initialDocument,immediatelyRender:false,enableContentCheck:true,onContentError:({editor:e})=>{e.setEditable(false);setContentError(true);},onUpdate:({editor:e})=>update(e.getJSON()),editorProps:{transformPasted:(slice,view)=>new Slice(Fragment.fromJSON(view.state.schema,((slice.content.toJSON() || []) as JSONContent[]).map(node=>cleanDocument(node))),slice.openStart,slice.openEnd),attributes:{class:"note-document",role:"textbox","aria-label":"Note content","aria-multiline":"true"}}});
 useEffect(()=>{
  if(state.id)onSavedId?.(state.id);
  if(state.id&&!note){window.history.replaceState(null,"",`/notes/${state.id}`);}
  if(state.status==="saved"&&state.id)window.dispatchEvent(new Event("interndev:note-saved"));
 },[state.id,state.status,note,onSavedId]);
 useEffect(()=>{
  const follow=(event:MouseEvent)=>{
   if(!queue.state.dirty||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   const anchor=event.target instanceof Element?event.target.closest("a"):null;
   if(!anchor||anchor.target==="_blank"||anchor.hasAttribute("download"))return;
   const url=new URL(anchor.href);if(url.href===window.location.href)return;
   event.preventDefault();event.stopPropagation();setLeaving(url.href);
  };
  const logout=(event:Event)=>{if(queue.state.dirty){event.preventDefault();void queue.flush();}};
  document.addEventListener("click",follow,true);window.addEventListener("interndev:before-logout",logout);
  return()=>{document.removeEventListener("click",follow,true);window.removeEventListener("interndev:before-logout",logout);};
 },[queue]);
 const count=editor?.getText().length||0;
 return <><Frame spacing="lg"><FrameHeader><div className="flex flex-wrap items-center justify-between gap-3"><FrameTitle>{note?"Edit note":"New note"}</FrameTitle><div className="flex items-center gap-2"><span role="status" aria-live="polite" className="text-xs text-muted-foreground">{state.status==="saving"?"Saving…":state.status==="unsaved"?"Unsaved changes":state.status==="error"?"Not saved":state.id?"Saved":"Start writing to save"}</span><Button type="button" size="sm" variant="outline" disabled={!state.dirty||state.status==="saving"||contentError} aria-busy={state.status==="saving"} onClick={()=>void queue.flush()}>{state.status==="saving"?<PendingContent label="Saving note…"/>:"Save now"}</Button></div></div></FrameHeader><FramePanel className="flex min-w-0 flex-col gap-4">{state.error&&<Alert role="alert" variant="destructive"><AlertDescription>{state.error}<Button type="button" size="sm" variant="outline" onClick={()=>void queue.flush()}>Retry save</Button></AlertDescription></Alert>}{contentError&&<Alert role="alert" variant="destructive"><AlertDescription>This note contains unsupported formatting. Editing is disabled to protect its saved content.</AlertDescription></Alert>}<div className="flex flex-col gap-2"><Label htmlFor="editor-title">Note title</Label><Input id="editor-title" placeholder="Untitled note" value={title} maxLength={200} disabled={contentError} onChange={event=>{setTitle(event.target.value);titleRef.current=event.target.value;if(editor)update(editor.getJSON());}}/></div>{editor?<><EditorToolbar editor={editor}/><EditorContent editor={editor}/><p className="text-xs text-muted-foreground tabular-nums">{count.toLocaleString()} characters · Autosaves as you write · ⌘/Ctrl+S to save</p></>:<LoadingRegion label="Loading editor" kind="editor"/>}</FramePanel></Frame><AlertDialog open={leaving!==null} onOpenChange={open=>{if(!open&&state.status!=="saving"&&!navigating)setLeaving(null);}}><AlertDialogContent onEscapeKeyDown={event=>{if(state.status==="saving"||navigating)event.preventDefault();}}><AlertDialogHeader><AlertDialogTitle>Save before leaving?</AlertDialogTitle><AlertDialogDescription>Your latest changes haven’t been saved yet. A failed save keeps you here so you can retry.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel type="button" disabled={state.status==="saving"||navigating}>Keep editing</AlertDialogCancel><Button type="button" variant="destructive" size="sm" disabled={state.status==="saving"||navigating} onClick={()=>{if(leaving){queue.discard();setNavigating(true);window.location.assign(leaving);}}}>Leave without saving</Button><AlertDialogAction type="button" disabled={state.status==="saving"||navigating} onClick={event=>{event.preventDefault();void queue.flush().then(saved=>{if(saved&&leaving){setNavigating(true);window.location.assign(leaving);}});}} aria-busy={state.status==="saving"||navigating}>{navigating?<PendingContent label="Opening page…"/>:state.status==="saving"?<PendingContent label="Saving and leaving…"/>:"Save and leave"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>;
}
