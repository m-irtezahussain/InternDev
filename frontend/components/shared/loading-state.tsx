import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { Frame, FramePanel } from "@/components/reui/frame";
/** Action feedback stays local: autosave must never block the writing surface. */
export function PendingContent({label}:{label:string}) {
 return <span role="status" aria-live="polite" className="inline-flex items-center gap-2"><Spinner role={undefined} aria-label={undefined} aria-hidden="true" className="motion-reduce:animate-none"/>{label}</span>;
}
export function LoadingRegion({label,kind="list"}:{label:string;kind?:"list"|"editor"}) {
 return <div role="status" aria-label={label} aria-busy="true" className="flex min-w-0 flex-col gap-4"><p className="text-sm text-muted-foreground">{label}…</p><div aria-hidden="true" className="flex flex-col gap-4">{kind==="editor"?<><Skeleton className="h-8 w-48"/><Skeleton className="h-8 w-full"/><Skeleton className="h-64 w-full"/></>:[1,2,3].map(row=><div key={row} className="flex flex-col gap-2"><Skeleton className="h-5 w-40"/><Skeleton className="h-4 w-3/4"/></div>)}</div></div>;
}
export function RouteLoading({label="Loading page",kind="list"}:{label?:string;kind?:"list"|"editor"}){
 return <div className="mx-auto w-full max-w-5xl p-4 md:p-8"><Frame><FramePanel><LoadingRegion label={label} kind={kind}/></FramePanel></Frame></div>;
}
