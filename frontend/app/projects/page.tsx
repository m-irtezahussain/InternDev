import { ProjectsScreen } from "@/components/projects/projects-screen";
import { WorkspaceShell } from "@/components/projects/workspace-shell";
export const metadata = { title: "Projects" };
export default function ProjectsPage() { return <WorkspaceShell><ProjectsScreen/></WorkspaceShell>; }
