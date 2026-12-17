import { Launch } from "@/components/play/Launch";
import type { Metadata, Viewport } from "next";
import dynamic from "next/dynamic";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import { ToastProvider } from "@/components/ui/Toast";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { PwaProvider } from "@/components/providers/PwaProvider";
import { MotionProvider } from "@/components/providers/MotionProvider";
import { WebVitals } from "@/components/analytics/WebVitals";
import { AppShell } from "@/components/ui/AppShell";
import { DemoBanner } from "@/components/ui/DemoBanner";
import { OverlapBackground } from "@/components/ui/OverlapBackground";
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

const LoginModal = dynamic(() => import("@/components/auth/LoginModal").then((m) => m.LoginModal), {
  ssr: false,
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
        {/* Set launch mode before paint. Storage errors and reduced motion skip the intro. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try {
          const replay=location.search==='?intro=1';
          if(location.pathname==='/' && (!location.search||replay) && !location.hash &&
             !matchMedia('(prefers-reduced-motion: reduce)').matches &&
             (replay||!sessionStorage.getItem('ometwin:intro'))){
            const first=replay||!localStorage.getItem('ometwin:seen');
            if(!replay){
              localStorage.setItem('ometwin:seen','1');
              sessionStorage.setItem('ometwin:intro','1');
            }
            document.documentElement.dataset.launchStart=String(performance.now());
            document.documentElement.dataset.launch=first?'first':'back';
          }
        }catch{}`,
          }}
        />
        <Launch />
        <OverlapBackground />
        <QueryProvider>
          <ToastProvider>
            <AuthProvider>
              <PwaProvider>
                <MotionProvider>
                  <DemoBanner />
                  <WebVitals />
                  <AppShell>{children}</AppShell>
                  <LoginModal />
                </MotionProvider>
              </PwaProvider>
            </AuthProvider>
          </ToastProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
