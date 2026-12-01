import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AdminSettlementBar } from "@/components/AdminSettlementBar";
import { MobileTabBar } from "@/components/MobileTabBar";
import { Navbar } from "@/components/Navbar";
import { PredictionSlipSheet } from "@/components/PredictionSlip";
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
  appleWebApp: { capable: true, title: "PitchCall", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b",
  colorScheme: "dark",
  // Lets content run under the notch / home indicator; safe-area insets are padded in CSS.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <Providers>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="px-6 pb-[calc(var(--tabbar-h)+1.5rem)] pt-4 lg:pb-8">
            <p className="mx-auto max-w-xl text-center text-[11px] leading-relaxed text-zinc-600">
              Free to play. Game Coins have no cash value and can&apos;t be bought or redeemed.
            </p>
          </footer>
          <MobileTabBar />
          <PredictionSlipSheet />
          <AdminSettlementBar />
        </Providers>
      </body>
    </html>
  );
}
