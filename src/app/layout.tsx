import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const body = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--ef-font-body" });
const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "600"], variable: "--ef-font-display" });

export const metadata: Metadata = {
  title: "EasyFlowy — Flow and diagram editor",
  description:
    "Draw strategy maps, sales flows, operations workflows, process flowcharts, data flows and wireframes. Bilingual (EN/ES), and everything stays in your browser.",
};

export const viewport: Viewport = {
  themeColor: "#2b59c3",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${body.variable} ${display.variable}`}>{children}</body>
    </html>
  );
}
