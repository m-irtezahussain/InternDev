export const metadata = {
  title: "InternDev",
  description: "Next.js frontend for the InternDev API",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
