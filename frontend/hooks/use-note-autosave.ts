"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { NoteAutosave } from "@/lib/note-autosave";
import { saveNote, type NoteInput } from "@/lib/notes";
export function useNoteAutosave(initial:NoteInput,id?:number){
 const [queue]=useState(()=>{const cryptoId=crypto.randomUUID();return new NoteAutosave(initial,id,(data,noteId)=>saveNote({...data,crypto_id:cryptoId},noteId));});
 const state=useSyncExternalStore(queue.subscribe,queue.snapshot,queue.snapshot);
 useEffect(()=>{
  const unload=(event:BeforeUnloadEvent)=>{if(queue.state.dirty){event.preventDefault();}};
  const key=(event:KeyboardEvent)=>{if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="s"){event.preventDefault();void queue.flush();}};
  window.addEventListener("beforeunload",unload);window.addEventListener("keydown",key);
  return()=>{window.removeEventListener("beforeunload",unload);window.removeEventListener("keydown",key);};
 },[queue]);
 return {queue,state};
}
