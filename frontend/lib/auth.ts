export interface AuthFields { name?: string; email: string; password: string }
export async function submitAuth(mode: "login" | "signup", fields: AuthFields): Promise<void> {
 const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) });
 if (!response.ok) throw new Error(response.status === 401 ? "That email and password don’t match. Please try again." : response.status === 400 ? "We couldn’t create your account. Check your details or try logging in." : "We couldn’t reach your workspace. Please try again.");
}
