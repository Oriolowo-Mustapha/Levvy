"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AppHeader,
  AudioVisualizer,
  BrowserReady,
  ErrorState,
  Icon,
  LanguageSelector,
  PillDot,
  PrimaryActionButton,
  SecondaryActionButton,
} from "../../components/ui";
import {
  errorText,
  preference,
  readAuth,
  request,
  saveAuth,
  storePreference,
} from "../../lib/client";
import type { UserProfileDto } from "../../lib/api";

export default function OnboardingPage() {
  return (
    <BrowserReady>
      <OnboardingContent />
    </BrowserReady>
  );
}

function OnboardingContent() {
  const router = useRouter();
  const initialAuth = readAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [role, setRole] = useState<"student" | "instructor">(
    () => initialAuth?.user.role || "student",
  );
  const [institution, setInstitution] = useState(
    () => initialAuth?.user.institution || "",
  );
  const [department, setDepartment] = useState(
    () => initialAuth?.user.department || "",
  );
  const [spokenLanguage, setSpokenLanguage] = useState(() =>
    preference("source", "auto"),
  );
  const [subtitleLanguage, setSubtitleLanguage] = useState(
    () => initialAuth?.user.preferredLanguage || preference("language", "en"),
  );
  const [captionFontSize, setCaptionFontSize] = useState<
    "sm" | "md" | "lg" | "xl"
  >(() => initialAuth?.user.captionFontSize || "md");
  const [accessibilityMode, setAccessibilityMode] = useState<
    "standard" | "deaf_hoh" | "international"
  >(() => initialAuth?.user.accessibilityMode || "standard");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const auth = readAuth();
    if (!auth) {
      router.replace("/login");
      return;
    }
    if (auth.user.onboardingCompleted === true) {
      router.replace("/dashboard");
    }
  }, [router]);

  if (!initialAuth || initialAuth.user.onboardingCompleted === true) {
    return null;
  }

  async function finish(e: FormEvent) {
    e.preventDefault();
    const auth = readAuth();
    if (!auth) {
      router.replace("/login");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const updated = await request<UserProfileDto>("/users/me/profile", {
        method: "PUT",
        body: JSON.stringify({
          firstName: auth.user.firstName,
          lastName: auth.user.lastName,
          role,
          institution: institution.trim() || undefined,
          department: department.trim() || undefined,
          preferredLanguage:
            role === "instructor" ? spokenLanguage : subtitleLanguage,
          accessibilityMode:
            role === "instructor" ? "standard" : accessibilityMode,
          captionFontSize: role === "instructor" ? "md" : captionFontSize,
          onboardingCompleted: true,
        }),
      });

      saveAuth({ ...auth, user: updated });
      if (role === "instructor") {
        storePreference("source", spokenLanguage);
      } else {
        storePreference("language", subtitleLanguage);
      }
      router.replace("/dashboard");
    } catch (err) {
      setError(errorText(err));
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
          <div className="onboarding-steps" aria-label="Onboarding progress">
            <span className={step === 1 ? "active" : "done"}>1. Your role</span>
            <span aria-hidden="true">·</span>
            <span className={step === 2 ? "active" : ""}>
              2. {role === "instructor" ? "Studio defaults" : "Learning setup"}
            </span>
          </div>
          <h1>
            Welcome, {initialAuth.user.firstName}.
            <span>
              {step === 1
                ? "Choose your workspace"
                : role === "instructor"
                  ? "Configure your studio"
                  : "Personalize your captions"}
            </span>
          </h1>
          <p>
            {step === 1
              ? "Levvy keeps Lecturer and Student workspaces strictly separated so you only see the tools you need."
              : role === "instructor"
                ? "Set your teaching department and default spoken language for live broadcasts."
                : "Choose your preferred subtitle language, caption size, and accessibility mode."}
          </p>
        </section>

        <section className="auth-card panel">
          {step === 1 ? (
            <div className="onboarding-panel">
              <div
                className="source-options"
                role="radiogroup"
                aria-label="Choose your Levvy role"
              >
                {(
                  [
                    [
                      "instructor",
                      "mic",
                      "Lecturer / Host",
                      "Host live lectures, manage room codes, record audio, and review transcripts.",
                    ],
                    [
                      "student",
                      "book",
                      "Student",
                      "Join live rooms, read translated captions, ask grounded questions, and generate study packs.",
                    ],
                  ] as const
                ).map(([roleKey, iconName, title, desc]) => (
                  <button
                    key={roleKey}
                    type="button"
                    role="radio"
                    aria-checked={role === roleKey}
                    className={role === roleKey ? "selected" : ""}
                    onClick={() => setRole(roleKey)}
                  >
                    <span className="icon-chip">
                      <Icon name={iconName} size={16} />
                    </span>
                    <span>
                      <strong>{title}</strong>
                      <small>{desc}</small>
                    </span>
                  </button>
                ))}
              </div>
              <p style={{ fontSize: 13, color: "var(--ink-2)" }}>
                Your account stays tailored to this role after setup.
              </p>
              <PrimaryActionButton type="button" onClick={() => setStep(2)}>
                Continue as{" "}
                {role === "instructor" ? "Lecturer" : "Student"}
                <PillDot />
              </PrimaryActionButton>
            </div>
          ) : (
            <form onSubmit={finish}>
              <label>
                Institution
                <input
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="e.g. University of Lagos"
                />
              </label>
              <label>
                {role === "instructor"
                  ? "Department / Subject area"
                  : "Department / Major"}
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. Computer Science"
                />
              </label>

              {role === "instructor" ? (
                <LanguageSelector
                  label="Default spoken lecture language"
                  caption="Deepgram Nova-3"
                  value={spokenLanguage}
                  onChange={setSpokenLanguage}
                  includeAuto
                />
              ) : (
                <>
                  <LanguageSelector
                    label="Preferred subtitle language"
                    caption="Translated live"
                    value={subtitleLanguage}
                    onChange={setSubtitleLanguage}
                  />
                  <label>
                    Caption size
                    <select
                      value={captionFontSize}
                      onChange={(e) =>
                        setCaptionFontSize(
                          e.target.value as "sm" | "md" | "lg" | "xl",
                        )
                      }
                    >
                      <option value="sm">Comfortable</option>
                      <option value="md">Large</option>
                      <option value="lg">Extra large</option>
                      <option value="xl">Largest</option>
                    </select>
                  </label>
                  <label>
                    Accessibility preference
                    <select
                      value={accessibilityMode}
                      onChange={(e) =>
                        setAccessibilityMode(
                          e.target.value as
                            | "standard"
                            | "deaf_hoh"
                            | "international",
                        )
                      }
                    >
                      <option value="standard">Standard</option>
                      <option value="deaf_hoh">Deaf / hard of hearing</option>
                      <option value="international">
                        International student
                      </option>
                    </select>
                  </label>
                </>
              )}

              {error && <ErrorState message={error} />}
              <div className="pill-switch">
                <SecondaryActionButton
                  type="button"
                  disabled={busy}
                  onClick={() => setStep(1)}
                >
                  Back
                </SecondaryActionButton>
                <PrimaryActionButton disabled={busy}>
                  {busy ? "Finishing setup…" : "Enter workspace"}
                  <PillDot />
                </PrimaryActionButton>
              </div>
            </form>
          )}
        </section>
      </main>
    </>
  );
}
