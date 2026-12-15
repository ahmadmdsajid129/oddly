"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { BrandMark } from "@/components/icons";
import { useAuth } from "@/components/providers/AuthProvider";

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (auth.isAuthenticated) {
      router.push("/");
    }
  }, [auth.isAuthenticated, router]);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      if (process.env.NODE_ENV !== "production") {
        const mockToken = `mock-google-token-web${Math.floor(1000 + Math.random() * 9000)}-WebPlayer`;
        const res = await auth.loginWithGoogleToken(mockToken);
        if (res.ok) {
          router.push("/");
        } else {
          setError(res.error || "Failed to sign in. Please try again.");
        }
      } else {
        setError("Google Sign-In is not configured in this environment. You can continue playing as a guest.");
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen text-ink flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[28px] bg-paper p-8 border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-pill bg-cream border border-ink/12 shadow-[0_12px_24px_-14px_rgba(20,18,58,0.22)] mx-auto flex items-center justify-center mb-6">
          <BrandMark size={36} />
        </div>

        <h1 className="font-display text-display-m font-extrabold text-ink mb-2">
          Someone out there is oddly like you
        </h1>
        <p className="font-body text-body-s text-muted max-w-sm mb-6 leading-relaxed">
          Sign in to preserve your daily oddness scores, protect your streak, and revisit your sealed stranger twins.
        </p>

        {/* NX-13: Why Sign In Card */}
        <div className="w-full mb-5 p-3.5 rounded-m bg-lavender/60 border-[2px] border-ink text-left space-y-1.5 text-xs font-body text-ink">
          <p className="font-display font-extrabold text-ink">Why sign in?</p>
          <p>✓ Keep your daily streak &amp; archive across devices</p>
          <p>✓ Unlock Keep requests &amp; Orbit doors with your twins</p>
          <p>✓ Sync your private Twin Passport (zero plaintext email stored)</p>
        </div>

        {error && (
          <div className="w-full mb-4 p-3 rounded-m bg-coral/20 border-[2px] border-ink text-error text-sm font-display font-bold text-left">
            {error}
          </div>
        )}

        <Button
          variant="primary"
          size="lg"
          className="w-full flex items-center justify-center gap-3 py-3.5 mb-4"
          onClick={handleGoogleLogin}
          isLoading={loading}
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="currentColor"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="currentColor"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="currentColor"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>Continue with Google</span>
        </Button>

        <p className="font-body text-caption text-muted">
          By signing in, you agree to our{" "}
          <a href="/terms" className="inline-flex items-center min-h-[44px] px-2 text-violet underline font-bold">
            Terms
          </a>{" "}
          and{" "}
          <a href="/privacy" className="inline-flex items-center min-h-[44px] px-1 text-violet underline font-bold">
            Privacy Notice
          </a>
          .
        </p>
      </div>
    </main>
  );
}
