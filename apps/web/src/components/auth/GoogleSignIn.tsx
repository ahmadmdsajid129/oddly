"use client";

import { useEffect, useRef, useState } from "react";
import { deskAction } from "@/components/ui/DeskSketch";
import { useAuth } from "@/components/providers/AuthProvider";

type GoogleApi = {
  initialize(options: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
  }): void;
  renderButton(
    element: HTMLElement,
    options: { theme: string; size: string; text: string; width: number }
  ): void;
};
type TurnstileApi = {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
};
type Providers = Window & { google?: { accounts: { id: GoogleApi } }; turnstile?: TurnstileApi };
const scripts = new Map<string, Promise<void>>();

function loadScript(src: string) {
  const existing = scripts.get(src);
  if (existing) return existing;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      scripts.delete(src);
      reject(new Error("Unable to load sign-in. Please try again."));
    };
    document.head.appendChild(script);
  });
  scripts.set(src, promise);
  return promise;
}

export function GoogleSignIn({ active = true }: { active?: boolean }) {
  const auth = useAuth();
  const login = useRef(auth.loginWithGoogleToken);
  login.current = auth.loginWithGoogleToken;
  const button = useRef<HTMLDivElement>(null);
  const challenge = useRef<HTMLDivElement>(null);
  const [retry, setRetry] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let widget: string | undefined;
    let observer: ResizeObserver | undefined;
    const providers = window as Providers;
    setReady(false);
    setBusy(false);
    setError(null);
    async function start() {
      try {
        const response = await fetch("/v1/auth/google/config", { cache: "no-store" });
        const config = response.ok
          ? ((await response.json()) as { clientId: string | null; siteKey: string | null })
          : null;
        if (!config?.clientId)
          throw new Error(
            "Google Sign-In is not configured in this environment. You can continue playing as a guest."
          );
        await loadScript("https://accounts.google.com/gsi/client");
        if (config.siteKey)
          await loadScript("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");
        if (cancelled || !button.current) return;
        const google = providers.google?.accounts.id;
        if (!google) throw new Error("Google sign-in could not load. Please try again.");
        const fail = (message: string) => {
          if (!cancelled) {
            setBusy(false);
            setError(message);
          }
        };
        async function finish(credential: string, token?: string) {
          if (cancelled) return;
          if (widget) {
            providers.turnstile?.remove(widget);
            widget = undefined;
          }
          const result = await login.current(credential, token);
          if (!cancelled) {
            setBusy(false);
            if (!result.ok) setError(result.error || "Sign-in failed. Please retry.");
          }
        }
        google.initialize({
          client_id: config.clientId,
          callback: ({ credential }) => {
            if (cancelled || !credential) return;
            setError(null);
            setBusy(true);
            if (!config.siteKey) {
              void finish(credential);
              return;
            }
            if (!providers.turnstile || !challenge.current) {
              fail("Security check unavailable. Please retry.");
              return;
            }
            if (widget) providers.turnstile.remove(widget);
            const reset = () => {
              if (widget) providers.turnstile?.remove(widget);
              widget = undefined;
              fail("Security check expired or failed. Please try again.");
            };
            widget = providers.turnstile.render(challenge.current, {
              sitekey: config.siteKey,
              action: "signup",
              size: "flexible",
              callback: (token: string) => void finish(credential, token),
              "error-callback": reset,
              "expired-callback": reset,
            });
          },
        });
        let previousWidth = 0;
        const render = () => {
          if (!button.current || cancelled) return;
          const width = Math.min(400, Math.floor(button.current.clientWidth));
          if (width <= 0 || width === previousWidth) return;
          previousWidth = width;
          button.current.replaceChildren();
          google.renderButton(button.current, {
            theme: "outline",
            size: "large",
            text: "continue_with",
            width,
          });
        };
        render();
        observer = new ResizeObserver(render);
        observer.observe(button.current);
        setReady(true);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Sign-in failed.");
      }
    }
    void start();
    return () => {
      cancelled = true;
      observer?.disconnect();
      if (widget) providers.turnstile?.remove(widget);
    };
  }, [active, retry]);

  return (
    <div className="space-y-2">
      <div ref={button} className={ready ? "min-h-11 flex justify-center" : "hidden"} />
      {!ready && (
        <button
          type="button"
          onClick={() => setRetry((n) => n + 1)}
          className={deskAction + " w-full justify-center"}
        >
          Continue with Google
        </button>
      )}
      <div ref={challenge} className="w-full overflow-hidden" />
      {busy && (
        <p role="status" className="text-sm">
          Completing secure sign-in…
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-m border-2 border-ink bg-coral/20 p-3 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
