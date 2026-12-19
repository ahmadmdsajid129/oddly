"use client";

import React, { useEffect, useState } from "react";
import { ResponsiveDialog } from "@/components/ui/Dialogs";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { useAuth } from "@/components/providers/AuthProvider";
import { BrandMark } from "@/components/icons";
import { ShieldCheck } from "lucide-react";
import { GoogleSignIn } from "./GoogleSignIn";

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
          <GoogleSignIn active={isOpen} />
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
