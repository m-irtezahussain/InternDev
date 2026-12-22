import type { JSONContent } from "@tiptap/core";
import type { Note } from "./notes";
export const EMPTY_DOCUMENT: JSONContent = { type: "doc", content: [{ type: "paragraph" }] };
export function documentForNote(note: Pick<Note, "content" | "content_format">): JSONContent {
 if (note.content_format === "tiptap") {
  const document: unknown = JSON.parse(note.content);
  if (!document || typeof document !== "object" || !("type" in document) || document.type !== "doc") throw new Error("This note’s document could not be opened. Its saved content has not been changed.");
  return document as JSONContent;
 }
 // Text is never passed to the HTML parser, even if an old note contains tags.
 return { type: "doc", content: note.content.split("\n").map(line => ({ type: "paragraph", ...(line ? { content: [{ type: "text", text: line }] } : {}) })) };
}
export function notePreview(note: Pick<Note,"content"|"content_format">): string {
 if (note.content_format !== "tiptap") return note.content;
 try {
  const walk = (node: JSONContent, depth=0): string => depth>32?"":node.text || (node.content || []).map(child=>walk(child,depth+1)).join(node.type === "paragraph" ? "" : " ");
  return walk(documentForNote(note)).trim();
 } catch { return "Rich-text note"; }
}

export function cleanDocument(document:JSONContent):JSONContent{
 const clean=(node:JSONContent):JSONContent=>{
  const marks=node.marks?.flatMap(mark=>{
   if(mark.type==="link"&&!/^(https?:|mailto:)/i.test(String(mark.attrs?.href||"")))return [];
   if(mark.type==="link")return [{type:"link",attrs:{href:mark.attrs?.href,target:"_blank",rel:"noopener noreferrer",class:null}}];
   if(mark.type!=="textStyle")return [mark];
   const attrs:Record<string,string>={};const color=String(mark.attrs?.color||"");const size=String(mark.attrs?.fontSize||"");
   if(/^var\(--note-ink-(red|blue|green|purple)\)$/.test(color))attrs.color=color;
   if(/^(12|14|16|18|24|32)px$/.test(size))attrs.fontSize=size;
   return Object.keys(attrs).length?[{type:"textStyle",attrs}]:[];
  });
  return {...node,...(node.content?{content:node.content.map(clean)}:{}),...(marks?{marks}:{})};
 };return clean(document);
}
