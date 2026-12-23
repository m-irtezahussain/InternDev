import "./globals.css";
export const dynamic = "force-dynamic";
export const metadata = { title: { default: "internDev — Your developer life, in one place", template: "%s | internDev" }, description: "Your personal developer assistant. Organize resources, your vault, project credentials, and todos in one workspace." };
export default function RootLayout({ children }) { return <html lang="en"><body>{children}</body></html>; }
