import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ANT — бесплатные ИИ-агенты с коннекторами",
  description:
    "Платформа ИИ-агентов: бесплатные модели, свои коннекторы, несколько агентов параллельно, управление экраном устройства.",
  applicationName: "ANT"
};

export const viewport: Viewport = {
  themeColor: "#07090c",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
