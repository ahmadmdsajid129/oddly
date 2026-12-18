import { PlayerSurface } from "./PlayerSurface";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "../styles/globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
  variable: "--font-bricolage",
});

const instrument = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-instrument",
});

export const metadata: Metadata = {
  title: "OmeTwin | Somewhere, someone thinks like you.",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32" },
    ],
    apple: "/apple-touch-icon.png",
  },
  description: "Five picks. About 30 seconds. One stranger twin anywhere in the world.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${bricolage.variable} ${instrument.variable}`}
    >
      <body className="bg-cream text-ink antialiased min-h-screen overflow-x-hidden relative">
        {/* The root layout survives client navigation and remounts on every document load. */}
        <PlayerSurface>{children}</PlayerSurface>
      </body>
    </html>
  );
}
