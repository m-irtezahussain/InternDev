export interface Project { id: number; name: string; description: string | null; created_at: string; updated_at: string }
export interface ProjectInput { name: string; description: string | null }
export class AuthenticationRequired extends Error {}
export async function projectRequest<T>(path: string, init?: RequestInit): Promise<T> {
 const response = await fetch(`/api/projects${path}`, { ...init, headers: { "Content-Type": "application/json", ...init?.headers }, cache: "no-store" });
 if (response.status === 401) throw new AuthenticationRequired();
 if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(typeof data.error === "string" ? data.error : "Something went wrong. Please try again."); }
 return response.status === 204 ? undefined as T : response.json();
}
export const listProjects = (offset: number) => projectRequest<Project[]>(`?offset=${offset}`);
export const saveProject = (data: ProjectInput, id?: number) => projectRequest<Project>(id ? `/${id}` : "", { method: id ? "PATCH" : "POST", body: JSON.stringify(data) });
export const deleteProject = (id: number) => projectRequest<void>(`/${id}`, { method: "DELETE" });
