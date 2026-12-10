import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Backup Monitor",
  description: "Monitoramento e licencas do Backup System",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
