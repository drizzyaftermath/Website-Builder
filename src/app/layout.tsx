import type { Metadata, Viewport } from "next";
import { Archivo_Black, Inter } from "next/font/google";
import "./globals.css";
import { SITE_URL } from "@/lib/outfits";

const display = Archivo_Black({ weight: "400", subsets: ["latin"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Choppers.LostFiles — Showroom",
  description: "Concept showroom for Choppers.LostFiles.",
  openGraph: {
    title: "Choppers.LostFiles — Showroom",
    description: "Swipe through the lost files.",
    images: [{ url: "/og/home.jpg", width: 1200, height: 630 }],
    type: "website",
  },
  twitter: { card: "summary_large_image", images: ["/og/home.jpg"] },
};

export const viewport: Viewport = { themeColor: "#F4F3F0" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
