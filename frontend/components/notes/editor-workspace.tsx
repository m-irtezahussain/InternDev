"use client";
import Link from "@/components/shared/loading-link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { LoadingRegion } from "@/components/shared/loading-state";
import { Alert, AlertDescription } from "@/components/reui/alert";
import { getNote, type Note } from "@/lib/notes";
import { documentForNote } from "@/lib/note-document";
import { NoteEditor } from "./note-editor";
import { NotesList } from "./notes-screen";
function EditorLayout({note,project}:{note?:Note;project?:number}){
 const context=note?.project_id??project;
 const [activeId,setActiveId]=useState(note?.id);
 return <><nav aria-label="Editor navigation" className="flex flex-wrap gap-3 text-sm"><Link href={context?`/notes?project_id=${context}`:"/notes"} className="underline underline-offset-4">Back to {context?"project notes":"all notes"}</Link></nav><div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(240px,300px)_minmax(0,1fr)]"><aside aria-label="Other notes" className="hidden min-w-0 xl:block"><NotesList project={context||undefined} selectedId={activeId}/></aside><div className="min-w-0"><NoteEditor note={note} project={project} onSavedId={setActiveId}/></div></div></>;
}
export function NewNoteWorkspace({project}:{project?:number}){return <EditorLayout project={project}/>;}
export function ExistingNoteWorkspace({id}:{id:number}){
 const [note,setNote]=useState<Note|null>(null),[error,setError]=useState(""),[version,setVersion]=useState(0);
 useEffect(()=>{let active=true;void getNote(id).then(note=>{documentForNote(note);if(active)setNote(note);}).catch(error=>{if(active)setError(error instanceof Error?error.message:"Couldn’t open this note.");});return()=>{active=false;};},[id,version]);
 if(error)return <div className="flex flex-col gap-4"><Alert role="alert" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert><div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={()=>{setError("");setVersion(v=>v+1);}}>Retry</Button><Button asChild size="sm" variant="outline"><Link href="/notes">Back to notes</Link></Button></div></div>;
 if(!note)return <LoadingRegion label="Loading note" kind="editor"/>;
 return <EditorLayout note={note}/>;
}
