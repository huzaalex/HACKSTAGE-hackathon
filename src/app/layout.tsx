import type { Metadata, Viewport } from "next";
import { Anton, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// Display: condensed poster type (festival headline language). UI: Geist. Labels and data tags: Geist Mono.
const anton = Anton({ weight: "400", subsets: ["latin"], variable: "--font-anton", display: "swap" });
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Stream-Snipe · Road to 150K",
  description:
    "International marketing intelligence for Nibiru and Beach, Please!: market ranking, budget allocation, music and creator intelligence, and a week-by-week campaign simulator.",
};

export const viewport: Viewport = {
  themeColor: "#050505",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${anton.variable} ${geist.variable} ${geistMono.variable}`}
    >
      <body className="bg-night text-ink antialiased">{children}</body>
    </html>
  );
}
