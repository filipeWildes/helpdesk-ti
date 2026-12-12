import type { Metadata } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DBS - Helpdesk",
  description:
    "Sistema de gestão de suporte de TI: chamados, filas, prioridades, SLA e histórico de atendimento.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-slate-100 font-sans text-slate-900 antialiased">
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
