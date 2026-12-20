"use client";
import { usePathname } from "next/navigation";
import { Launch } from "@/components/play/Launch";
import dynamic from "next/dynamic";
import { ToastProvider } from "@/components/ui/Toast";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { ChatLiveProvider } from "@/components/providers/ChatLiveProvider";
import { PwaProvider } from "@/components/providers/PwaProvider";
import { MotionProvider } from "@/components/providers/MotionProvider";
import { WebVitals } from "@/components/analytics/WebVitals";
import { AppShell } from "@/components/ui/AppShell";
import { DemoBanner } from "@/components/ui/DemoBanner";
const LoginModal = dynamic(() => import("@/components/auth/LoginModal").then((m) => m.LoginModal), {
  ssr: false,
});

export function PlayerSurface({ children }: { children: React.ReactNode }) {
  if (usePathname() === "/playground-preview") return <>{children}</>;
  return (
    <>
      <Launch />
      <QueryProvider>
        <ToastProvider>
          <AuthProvider>
            <ChatLiveProvider>
              <PwaProvider>
                <MotionProvider>
                  <DemoBanner />
                  <WebVitals />
                  <AppShell>{children}</AppShell>
                  <LoginModal />
                </MotionProvider>
              </PwaProvider>
            </ChatLiveProvider>
          </AuthProvider>
        </ToastProvider>
      </QueryProvider>
    </>
  );
}
