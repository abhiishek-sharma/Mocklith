import type { Metadata } from "next";
import mark from "@/assets/mocklith-mark.png";
import { AppShell } from "@/components/AppShell";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  description:
    "Adaptive interviews from a job description or resume, plus GitHub-informed resume review.",
  icons: { icon: { url: mark.src, type: "image/png" } },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased"><AppShell>{children}</AppShell></body>
    </html>
  );
}
