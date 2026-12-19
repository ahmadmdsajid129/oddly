"use client";

import React, { useEffect, useState } from "react";
import { ResponsiveDialog } from "@/components/ui/Dialogs";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { useAuth } from "@/components/providers/AuthProvider";
import { BrandMark } from "@/components/icons";
import { ShieldCheck } from "lucide-react";

interface LoginModalProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function LoginModal({ open, onOpenChange }: LoginModalProps) {
  const auth = useAuth();
  const isOpen = open !== undefined ? open : auth.isLoginModalOpen;
  const handleOpenChange =
    onOpenChange || ((val: boolean) => (val ? auth.openLoginModal() : auth.closeLoginModal()));

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [customToken, setCustomToken] = useState("");

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      if (process.env.NODE_ENV !== "production") {
        const mockToken = `mock-google-token-user${Math.floor(1000 + Math.random() * 9000)}-OddlyPlayer`;
        const res = await auth.loginWithGoogleToken(mockToken);
        if (!res.ok) {
          setError(res.error || "Failed to sign in. Please try again.");
        }
      } else {
        setError(
          "Google Sign-In is not configured in this environment. You can continue playing as a guest."
        );
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  const handleCustomTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customToken.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await auth.loginWithGoogleToken(customToken.trim());
      if (!res.ok) {
        setError(res.error || "Invalid token");
      }
    } catch (err: any) {
      setError(err?.message || "Token verification failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setShowAdvanced(false);
      setCustomToken("");
    }
  }, [isOpen]);

  return (
    <ResponsiveDialog
      open={isOpen}
      onOpenChange={handleOpenChange}
      title="Sign in to OmeTwin"
      deskArt="account"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 p-3 rounded-m bg-paper border-2 border-dashed border-ink">
          <div className="shrink-0 size-14 rounded-pill border-2 border-ink bg-cream shadow-sticker grid place-items-center -rotate-6">
            <BrandMark size={40} />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-lg sm:text-xl font-extrabold leading-tight">
              Keep your discoveries.
            </h3>
            <p className="text-xs text-muted mt-1">
              One account for your Twins and all the little moments you collect.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0 rounded-m border-2 border-ink bg-lavender p-2.5 space-y-1">
            <DeskSketch kind="streak" className="size-9 -rotate-6" />
            <p className="font-display text-sm font-extrabold">Save your streak</p>
            <p className="text-xs text-muted">Your Drops and archive across devices.</p>
          </div>
          <div className="min-w-0 rounded-m border-2 border-ink bg-sun/40 p-2.5 space-y-1">
            <DeskSketch kind="orbit" className="size-9 rotate-6" />
            <p className="font-display text-sm font-extrabold">Keep your Twins</p>
            <p className="text-xs text-ink">Open Orbits and shared activities.</p>
          </div>
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-m border-2 border-ink bg-coral/20 p-3 text-sm break-words"
          >
            {error}
          </p>
        )}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className={
              deskAction +
              " w-full justify-center !bg-paper text-base disabled:opacity-50 disabled:cursor-not-allowed"
            }
          >
            {loading ? (
              <span
                aria-hidden="true"
                className="size-5 rounded-pill border-2 border-ink border-t-transparent motion-safe:animate-spin"
              />
            ) : (
              <svg aria-hidden="true" className="size-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span>{loading ? "Signing in…" : "Continue with Google"}</span>
          </button>
          <button
            type="button"
            className={deskAction + " w-full justify-center !bg-cream"}
            onClick={() => handleOpenChange(false)}
            disabled={loading}
          >
            Continue as a guest
          </button>
        </div>
        {process.env.NODE_ENV !== "production" && (
          <div className="space-y-2">
            <button
              type="button"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="min-h-11 text-xs font-bold underline underline-offset-4"
            >
              {showAdvanced ? "Hide manual token" : "Developer: enter custom ID token"}
            </button>
            {showAdvanced && (
              <form onSubmit={handleCustomTokenSubmit} className="space-y-2">
                <label htmlFor="login-dev-token" className="block text-xs font-bold">
                  Google ID token
                </label>
                <input
                  id="login-dev-token"
                  type="text"
                  value={customToken}
                  onChange={(e) => setCustomToken(e.target.value)}
                  autoComplete="off"
                  className="w-full min-h-11 px-3 py-2 text-sm rounded-m bg-paper border-2 border-ink"
                  placeholder="Google ID token"
                />
                <button
                  type="submit"
                  className={deskAction + " w-full justify-center"}
                  disabled={loading || !customToken.trim()}
                >
                  Submit token
                </button>
              </form>
            )}
          </div>
        )}
        <div className="flex items-start gap-2 border-t-2 border-dashed border-ink pt-3 text-xs text-muted">
          <ShieldCheck size={17} className="text-ink shrink-0" />
          <p>Your email is stored as a hash. We never post to your Google account.</p>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
