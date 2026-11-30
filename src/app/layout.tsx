import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AdminSettlementBar } from "@/components/AdminSettlementBar";
import { Navbar } from "@/components/Navbar";
import { Providers } from "@/components/Providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "PitchCall · Live Cricket Predictions with Game Coins",
    template: "%s · PitchCall",
  },
  description:
    "Free-to-play live cricket prediction game. Call match winners and over-by-over outcomes with virtual Game Coins.",
};

export const viewport: Viewport = {
  themeColor: "#06080d",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <Providers>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-slate-800/80 px-4 py-6 pb-20 text-center text-xs leading-relaxed text-slate-500 lg:pb-6">
            PitchCall is a free-to-play social prediction game. Game Coins are virtual, have no cash value and cannot be
            purchased, deposited, withdrawn or redeemed. Real match data comes from CricketData.org; practice matches are
            simulated.
          </footer>
          <AdminSettlementBar />
        </Providers>
      </body>
    </html>
  );
}
