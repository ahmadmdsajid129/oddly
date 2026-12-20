"use client";

import { useEffect, useRef, useState } from "react";
import { deskAction } from "@/components/ui/DeskSketch";
import { useAuth } from "@/components/providers/AuthProvider";

type GoogleApi = {
  initialize(options: {
    client_id: string;
    use_fedcm_for_button?: boolean;
    button_auto_select?: boolean;
    callback: (response: { credential?: string }) => void;
  }): void;
  renderButton(
    element: HTMLElement,
    options: {
      theme: string;
      size: string;
      text: string;
      width: number;
      click_listener?: () => void;
    }
  ): void;
};
type TurnstileApi = {
  render(element: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
};
type Providers = Window & { google?: { accounts: { id: GoogleApi } }; turnstile?: TurnstileApi };
const scripts = new Map<string, Promise<void>>();
const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";
const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

function loadScript(src: string, provider: string) {
  const existing = scripts.get(src);
  if (existing) return existing;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    const fail = () => {
      clearTimeout(timeout);
      script.onload = null;
      script.onerror = null;
      script.remove();
      scripts.delete(src);
      reject(new Error(`${provider} could not load. Please try again.`));
    };
    const timeout = window.setTimeout(fail, 12000);
    script.onload = () => {
      clearTimeout(timeout);
      resolve();
    };
    script.onerror = fail;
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
  const [chooserSlow, setChooserSlow] = useState(false);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let widget: string | undefined;
    let observer: ResizeObserver | undefined;
    let inFlight = false;
    let chooserTimer: number | undefined;
    const providers = window as Providers;
    setReady(false);
    setBusy(false);
    setError(null);
    setChooserSlow(false);
    async function start() {
      try {
        const response = await fetch("/v1/auth/google/config", {
          cache: "no-store",
          signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) throw new Error("Sign-in is temporarily unavailable. Please try again.");
        const config = (await response.json()) as {
          clientId: string | null;
          siteKey: string | null;
        };
        if (!config?.clientId)
          throw new Error(
            "Google Sign-In is not configured in this environment. You can continue playing as a guest."
          );
        if (!providers.google?.accounts.id) await loadScript(GOOGLE_SCRIPT, "Google sign-in");
        if (cancelled || !button.current) return;
        const google = providers.google?.accounts.id;
        if (!google) {
          scripts.delete(GOOGLE_SCRIPT);
          throw new Error("Google sign-in could not load. Please try again.");
        }
        const fail = (message: string) => {
          inFlight = false;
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
          try {
            const result = await login.current(credential, token);
            if (!result.ok) fail(result.error || "Sign-in failed. Please retry.");
            else if (!cancelled) setBusy(false);
          } catch {
            fail("Sign-in failed. Please retry.");
          } finally {
            inFlight = false;
          }
        }
        async function verify(credential: string, siteKey: string) {
          try {
            if (!providers.turnstile) await loadScript(TURNSTILE_SCRIPT, "The security check");
            if (cancelled) return;
            if (!providers.turnstile || !challenge.current) {
              scripts.delete(TURNSTILE_SCRIPT);
              throw new Error("Security check unavailable. Please retry.");
            }
            if (widget) providers.turnstile.remove(widget);
            const reset = () => {
              if (widget) providers.turnstile?.remove(widget);
              widget = undefined;
              fail("Security check expired or failed. Please try again.");
            };
            widget = providers.turnstile.render(challenge.current, {
              sitekey: siteKey,
              action: "signup",
              size: "flexible",
              callback: (token: string) => void finish(credential, token),
              "error-callback": reset,
              "expired-callback": reset,
            });
          } catch (err) {
            fail(err instanceof Error ? err.message : "Security check failed. Please retry.");
          }
        }
        google.initialize({
          client_id: config.clientId,
          use_fedcm_for_button: retry % 2 === 0,
          button_auto_select: false,
          callback: ({ credential }) => {
            if (cancelled || !credential || inFlight) return;
            window.clearTimeout(chooserTimer);
            setChooserSlow(false);
            inFlight = true;
            setError(null);
            setBusy(true);
            if (config.siteKey) void verify(credential, config.siteKey);
            else void finish(credential);
          },
        });
        let previousWidth = 0;
        const render = () => {
          if (!button.current || cancelled) return;
          const width = Math.min(400, Math.floor(button.current.clientWidth));
          if (width <= 0 || width === previousWidth) return;
          previousWidth = width;
          button.current.replaceChildren();
          try {
            google.renderButton(button.current, {
              theme: "outline",
              size: "large",
              text: "continue_with",
              width,
              click_listener: () => {
                if (cancelled || inFlight) return;
                window.clearTimeout(chooserTimer);
                setChooserSlow(false);
                chooserTimer = window.setTimeout(() => {
                  if (!cancelled && !inFlight) setChooserSlow(true);
                }, 10000);
              },
            });
            setReady(true);
          } catch {
            setReady(false);
            fail("Google's sign-in button could not load. Please try again.");
          }
        };
        render();
        observer = new ResizeObserver(render);
        observer.observe(button.current);
        // Warm up the security provider without delaying the actual Google button.
        if (config.siteKey && !providers.turnstile) {
          void loadScript(TURNSTILE_SCRIPT, "The security check").catch(() => undefined);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error && err.name !== "TimeoutError"
              ? err.message
              : "Sign-in is taking too long. Please try again."
          );
        }
      }
    }
    void start();
    return () => {
      cancelled = true;
      window.clearTimeout(chooserTimer);
      observer?.disconnect();
      if (widget) providers.turnstile?.remove(widget);
    };
  }, [active, retry]);

  return (
    <div className="space-y-2">
      <div ref={button} className="flex justify-center" />
      {!ready && (
        <button
          type="button"
          onClick={() => setRetry((n) => n + 1)}
          disabled={!error}
          aria-busy={!error}
          className={deskAction + " w-full justify-center disabled:cursor-wait"}
        >
          {error ? "Retry Google sign-in" : "Connecting to Google..."}
        </button>
      )}
      <div ref={challenge} className="w-full overflow-hidden" />
      {chooserSlow && !busy && (
        <div className="space-y-2">
          <p role="status" className="text-sm">
            If the Google account chooser did not open, try the alternate sign-in method.
          </p>
          <button
            type="button"
            className={deskAction + " w-full justify-center"}
            onClick={() => setRetry((n) => n + 1)}
          >
            Try alternate sign-in
          </button>
        </div>
      )}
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
