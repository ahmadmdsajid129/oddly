"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { GoogleSignIn } from "@/components/auth/GoogleSignIn";
import { BrandMark } from "@/components/icons";
import { useAuth } from "@/components/providers/AuthProvider";

export default function LoginPage() {
  const router = useRouter();
  const auth = useAuth();
  useEffect(() => {
    if (auth.isAuthenticated) {
      router.push("/");
    }
  }, [auth.isAuthenticated, router]);

  return (
    <main className="min-h-screen text-ink flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md rounded-l bg-paper p-5 sm:p-8 border-[2.5px] border-ink shadow-sticker flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-pill bg-cream border-2 border-ink shadow-sticker mx-auto flex items-center justify-center mb-6">
          <BrandMark size={36} />
        </div>

        <h1 className="font-display text-display-m font-extrabold text-ink mb-2">
          Somewhere, someone thinks like you.
        </h1>
        <p className="font-body text-body-s text-muted max-w-sm mb-6 leading-relaxed">
          Sign in to preserve your daily oddness scores, protect your streak, and revisit your
          sealed stranger twins.
        </p>

        {/* NX-13: Why Sign In Card */}
        <div className="w-full mb-5 p-3.5 rounded-m bg-lavender/60 border-[2px] border-ink text-left space-y-1.5 text-xs font-body text-ink">
          <p className="font-display font-extrabold text-ink">Why sign in?</p>
          <p>✓ Keep your daily streak &amp; archive across devices</p>
          <p>✓ Unlock Keep requests &amp; Orbit doors with your twins</p>
          <p>✓ Sync your private Twin Passport (zero plaintext email stored)</p>
        </div>

        <div className="w-full mb-4">
          <GoogleSignIn />
        </div>
        <p className="font-body text-caption text-muted">
          By signing in, you agree to our{" "}
          <a
            href="/terms"
            className="inline-flex items-center min-h-[44px] px-2 text-violet underline font-bold"
          >
            Terms
          </a>{" "}
          and{" "}
          <a
            href="/privacy"
            className="inline-flex items-center min-h-[44px] px-1 text-violet underline font-bold"
          >
            Privacy Notice
          </a>
          .
        </p>
      </div>
    </main>
  );
}
