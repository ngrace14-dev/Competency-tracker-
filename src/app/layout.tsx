import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sentinel // Veritas-Eval — Proctored Competency & Behavioral Audit",
  description:
    "AI-driven competency assessment with keystroke biometrics, focus locking, OCR prompt trapping, and per-user GitHub/Network audit snapshots.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100">{children}</body>
    </html>
  );
}
