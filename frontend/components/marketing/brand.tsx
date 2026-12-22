import Link from "@/components/shared/loading-link";
import { Terminal } from "lucide-react";
export function Brand() {
  return <Link href="/" className="inline-flex items-center gap-2 font-semibold text-xl tracking-tight" aria-label="internDev home"><span className="brand-icon"><Terminal size={20} aria-hidden="true" /></span>internDev<span className="text-muted-foreground font-normal text-sm">/</span></Link>;
}
