"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthenticationRequired, listProjects, type Project } from "@/lib/projects";
export function useProjects() {
 const router = useRouter();
 const [projects, setProjects] = useState<Project[]>([]);
 const [loading, setLoading] = useState(true);
 const [error, setError] = useState("");
 const [offset, updateOffset] = useState(0);
 const [version, setVersion] = useState(0);
 const handleError = useCallback((error: unknown) => {
  if (error instanceof AuthenticationRequired) { router.replace("/login"); router.refresh(); return "Your session has expired."; }
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
 }, [router]);
 const reload = useCallback(() => { setLoading(true); setError(""); setVersion(v => v + 1); }, []);
 const setOffset = (value: number) => { setLoading(true); setError(""); updateOffset(value); };
 useEffect(() => {
  let active = true;
  void listProjects(offset).then(data => { if (active) setProjects(data); }).catch(error => { if (active) setError(handleError(error)); }).finally(() => { if (active) setLoading(false); });
  return () => { active = false; };
 }, [offset, version, handleError]);
 return { projects, loading, error, offset, setOffset, reload, handleError };
}
