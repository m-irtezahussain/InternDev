import type { Note, NoteInput } from "./notes";
export type SaveStatus = "saved" | "unsaved" | "saving" | "error";
export interface SaveState { status: SaveStatus; error: string; id?: number; dirty: boolean }
/** Serializes saves and coalesces edits; a new note is created only once. */
export class NoteAutosave {
 private latest: NoteInput;
 private saved: string;
 private timer?: ReturnType<typeof setTimeout>;
 private running?: Promise<boolean>;
 private listeners = new Set<() => void>();
 private disposed = false;
 state: SaveState;
 constructor(initial: NoteInput, id: number | undefined, private persist: (input: NoteInput,id?:number)=>Promise<Note>, private delay=800) {
  this.latest=initial;this.saved=JSON.stringify(initial);this.state={status:"saved",error:"",id,dirty:false};
 }
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};};
 snapshot=()=>this.state;
 private emit(state: SaveState){this.state=state;if(!this.disposed)this.listeners.forEach(listener=>listener());}
 update(input:NoteInput){
  this.latest=input;const dirty=JSON.stringify(input)!==this.saved;
  this.emit({...this.state,dirty,status:this.running?"saving":dirty?"unsaved":"saved",error:""});
  clearTimeout(this.timer);if(dirty)this.timer=setTimeout(()=>{void this.flush();},this.delay);
 }
 flush=():Promise<boolean>=>{
  clearTimeout(this.timer);
  if(this.running)return this.running;
  const run=async()=>{
   while(JSON.stringify(this.latest)!==this.saved){
    const input=this.latest;const serialized=JSON.stringify(input);
    if(!input.title.trim()||input.title.length>200||input.content.length>200000){this.emit({...this.state,status:"error",dirty:true,error:"Use a title up to 200 characters and a document up to 200,000 characters including formatting."});return false;}
    this.emit({...this.state,status:"saving",error:"",dirty:true});
    try{const note=await this.persist(input,this.state.id);this.saved=serialized;this.emit({id:note.id,status:"saved",error:"",dirty:JSON.stringify(this.latest)!==serialized});}
    catch(error){clearTimeout(this.timer);this.emit({...this.state,status:"error",dirty:true,error:error instanceof Error&&error.message?error.message:"Couldn’t save. Please retry."});return false;}
   }
   this.emit({...this.state,status:"saved",error:"",dirty:false});return true;
  };
  // Defer execution so running is assigned before subscribers can request a save.
  this.running=Promise.resolve().then(run).finally(()=>{this.running=undefined;});return this.running;
 };
 discard(){clearTimeout(this.timer);this.latest=JSON.parse(this.saved) as NoteInput;this.emit({...this.state,status:"saved",error:"",dirty:false});}
 dispose(){this.disposed=true;clearTimeout(this.timer);this.listeners.clear();}
}
