"use client";
import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { Spinner } from "@/components/ui/spinner";
function LinkPending(){
 const {pending}=useLinkStatus();
 return pending?<span role="status" aria-label="Opening page" className="inline-flex items-center"><Spinner role={undefined} aria-label={undefined} aria-hidden="true" className="motion-reduce:animate-none"/><span className="sr-only">Opening page…</span></span>:null;
}
export default function LoadingLink({children,...props}:ComponentProps<typeof NextLink>){return <NextLink {...props}>{children}<LinkPending/></NextLink>;}
