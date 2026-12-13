import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Oddly Mission Control",
  description: "Independent Admin Host for Oddly Operations",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

