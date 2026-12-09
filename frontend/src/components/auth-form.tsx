"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AppHeader,
  AudioVisualizer,
  ErrorState,
  Icon,
  PillDot,
  PrimaryActionButton,
} from "./ui";
import { request, errorText, saveAuth } from "../lib/client";
import type { AuthResponseDto } from "../lib/api";

export function AuthForm({ register = false }: { register?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRole, setSelectedRole] = useState<"student" | "instructor">(
    "student",
  );
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    try {
      const data = await request<AuthResponseDto>(
        register ? "/auth/register" : "/auth/login",
        {
          method: "POST",
          body: JSON.stringify({
            ...values,
            ...(register ? { role: selectedRole } : {}),
            rememberMe: remember,
          }),
        },
      );
      saveAuth(data, remember);
      router.push(
        data.user.onboardingCompleted === false ? "/onboarding" : "/dashboard",
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <AppHeader />
      <main id="main" className="auth-main">
        <section className="auth-intro">
          <AudioVisualizer hero />
          <h1>
            {register ? "Create Your" : "Welcome Back"}
            <span>{register ? "Workspace" : "to Levvy"}</span>
          </h1>
          <p>Your lectures, your language, your own pace.</p>
        </section>
        <section className="auth-card panel">
          <form onSubmit={submit}>
            {register && (
              <>
                <div className="form-row">
                  <label>
                    First name
                    <input
                      name="firstName"
                      autoComplete="given-name"
                      required
                    />
                  </label>
                  <label>
                    Last name
                    <input
                      name="lastName"
                      autoComplete="family-name"
                      required
                    />
                  </label>
                </div>
                <div className="role-picker">
                  <span className="entry-label">I’m joining as</span>
                  <div
                    className="source-options"
                    role="radiogroup"
                    aria-label="Account role"
                  >
                    {(
                      [
                        [
                          "student",
                          "book",
                          "Student",
                          "Live captions, translation & study packs",
                        ],
                        [
                          "instructor",
                          "mic",
                          "Lecturer / Host",
                          "Broadcast rooms, recordings & transcripts",
                        ],
                      ] as const
                    ).map(([roleKey, iconName, title, desc]) => (
                      <button
                        key={roleKey}
                        type="button"
                        role="radio"
                        aria-checked={selectedRole === roleKey}
                        className={selectedRole === roleKey ? "selected" : ""}
                        onClick={() => setSelectedRole(roleKey)}
                      >
                        <span className="icon-chip">
                          <Icon name={iconName} size={15} />
                        </span>
                        <span>
                          <strong>{title}</strong>
                          <small>{desc}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            <label>
              Email address
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <label>
              Password
              <div className="password-field">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={register ? 8 : 1}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </label>
            {error && <ErrorState message={error} />}
            <label className="remember-check">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>Keep me signed in for 7 days</span>
            </label>
            <PrimaryActionButton disabled={busy}>
              {busy
                ? "Just a moment…"
                : register
                  ? "Create account"
                  : "Sign in"}
              <PillDot />
            </PrimaryActionButton>
          </form>
          <p className="auth-switch">
            {register ? "Already have an account?" : "New to Levvy?"}{" "}
            <Link href={register ? "/login" : "/signup"}>
              {register ? "Sign in" : "Create an account"}
            </Link>
          </p>
          <GoogleSignIn
            rememberMe={remember}
            onSuccess={(data) => {
              saveAuth(data, remember);
              router.push(
                data.user.onboardingCompleted === false
                  ? "/onboarding"
                  : "/dashboard",
              );
            }}
          />
        </section>
      </main>
    </>
  );
}

function GoogleSignIn({
  rememberMe,
  onSuccess,
}: {
  rememberMe: boolean;
  onSuccess: (data: AuthResponseDto) => void;
}) {
  const [clientId, setClientId] = useState(
    () => process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [rendered, setRendered] = useState(false);

  async function renderGoogleButton(resolvedClientId: string) {
    const google = await new Promise<GoogleIdentity>((resolve, reject) => {
      if (window.google) return resolve(window.google);
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = () =>
        window.google
          ? resolve(window.google)
          : reject(new Error("Google sign-in unavailable."));
      script.onerror = () =>
        reject(new Error("Unable to load Google sign-in."));
      document.head.appendChild(script);
    });
    google.accounts.id.initialize({
      client_id: resolvedClientId,
      callback: async ({ credential }) => {
        try {
          onSuccess(
            await request<AuthResponseDto>("/auth/google", {
              method: "POST",
              body: JSON.stringify({ idToken: credential, rememberMe }),
            }),
          );
        } catch (e) {
          setError(errorText(e));
        } finally {
          setBusy(false);
        }
      },
    });
    const root = document.getElementById("google-sign-in");
    if (root) {
      root.replaceChildren();
      google.accounts.id.renderButton(root, {
        type: "standard",
        theme: "outline",
        size: "large",
        shape: "pill",
      });
      setRendered(true);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      let resolved = clientId;
      if (!resolved) {
        try {
          const cfg = await request<{ googleClientId?: string }>("/auth/config");
          resolved = cfg.googleClientId || "";
          if (active && resolved) setClientId(resolved);
        } catch {
          return;
        }
      }
      if (!active || !resolved) return;
      try {
        await renderGoogleButton(resolved);
      } catch {
        // Keep fallback button visible if GIS script fails to preload
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  async function start() {
    setBusy(true);
    setError("");
    try {
      let resolvedClientId = clientId;
      if (!resolvedClientId) {
        const cfg = await request<{ googleClientId?: string }>("/auth/config");
        resolvedClientId = cfg.googleClientId || "";
        if (resolvedClientId) setClientId(resolvedClientId);
      }
      if (!resolvedClientId)
        throw new Error(
          "Google sign-in is not configured yet. Please use email sign-in.",
        );
      await renderGoogleButton(resolvedClientId);
      setBusy(false);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <div className="google-auth">
      {!rendered && (
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => void start()}
        >
          {busy ? "Loading Google…" : "Continue with Google"}
        </button>
      )}
      <div id="google-sign-in" />
      {error && <ErrorState message={error} />}
    </div>
  );
}
interface GoogleIdentity {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (data: { credential: string }) => void;
      }) => void;
      renderButton: (
        element: HTMLElement,
        options: Record<string, string>,
      ) => void;
    };
  };
}
declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}
