"use client";
import { useState } from "react";
import Image from "next/image";
import { Globe } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const credentialPlatforms = [
 {name:"GitHub",logo:"github",monochrome:true},
 {name:"GitLab",logo:"gitlab"},
 {name:"Bitbucket",logo:"bitbucket"},
 {name:"AWS",logo:"aws"},
 {name:"Azure",logo:"azure"},
 {name:"Google Cloud",logo:"google-cloud"},
 {name:"Docker Hub",logo:"docker"},
 {name:"Vercel",logo:"vercel",monochrome:true},
 {name:"Netlify",logo:"netlify"},
 {name:"Supabase",logo:"supabase"},
 {name:"Firebase",logo:"firebase"},
 {name:"Cloudflare",logo:"cloudflare"},
] as const;

export function PlatformLabel({value}:{value:string}){
 const platform=credentialPlatforms.find(platform=>platform.name.toLowerCase()===value.toLowerCase());
 return <span className="flex min-w-0 items-center gap-2">{platform?<Image src={`/platforms/${platform.logo}.svg`} alt="" aria-hidden="true" width={16} height={16} unoptimized className={`size-4 shrink-0 object-contain ${"monochrome" in platform&&platform.monochrome?"dark:invert":""}`}/>:<Globe className="size-4 shrink-0 text-muted-foreground" aria-hidden="true"/>}<span className="truncate">{value}</span></span>;
}

export function PlatformSelect({value,onValueChange,disabled=false}:{value:string;onValueChange:(value:string)=>void;disabled?:boolean}){
 const known=credentialPlatforms.find(platform=>platform.name.toLowerCase()===value.toLowerCase());
 const [custom,setCustom]=useState(Boolean(value&&!known));
 const selected=custom?"__custom__":known?.name||"__none__";
 function select(next:string){
  setCustom(next==="__custom__");
  onValueChange(next==="__custom__"||next==="__none__"?"":next);
 }
 return <div className="flex min-w-0 flex-col gap-2">
  <Select value={selected} onValueChange={select} disabled={disabled}>
   <SelectTrigger id="credential-platform" className="w-full min-w-0"><SelectValue><PlatformLabel value={custom?(value||"Other platform"):known?.name||"Not specified"}/></SelectValue></SelectTrigger>
   <SelectContent position="popper">
    <SelectItem value="__none__" textValue="Not specified"><PlatformLabel value="Not specified"/></SelectItem>
    {credentialPlatforms.map(platform=><SelectItem key={platform.name} value={platform.name} textValue={platform.name}><PlatformLabel value={platform.name}/></SelectItem>)}
    <SelectItem value="__custom__" textValue="Other platform"><PlatformLabel value="Other platform"/></SelectItem>
   </SelectContent>
  </Select>
  {custom&&<div className="flex min-w-0 flex-col gap-2"><Label htmlFor="credential-custom-platform">Platform name</Label><Input id="credential-custom-platform" value={value} onChange={event=>onValueChange(event.target.value)} maxLength={200} placeholder="Enter platform name" disabled={disabled}/></div>}
 </div>;
}
