"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AppHeader,
  BrowserReady,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
} from "../../components/ui";
import { LecturerDashboard } from "../../components/dashboard/lecturer-dashboard";
import { StudentDashboard } from "../../components/dashboard/student-dashboard";
import { clearAuth, errorText, readAuth, request } from "../../lib/client";
import type { UserDashboardDto } from "../../lib/api";

export default function DashboardPage() {
  return (
    <BrowserReady>
      <DashboardContent />
    </BrowserReady>
  );
}

function DashboardContent() {
  const router = useRouter();
  const [data, setData] = useState<UserDashboardDto | null>(null);
  const [loading, setLoading] = useState(() => !!readAuth());
  const [error, setError] = useState("");
  const signedIn = !!readAuth();

  async function load() {
    try {
      const result = await request<UserDashboardDto>("/users/me/dashboard");
      if (result.profile.onboardingCompleted === false) {
        router.replace("/onboarding");
        return;
      }
      setData(result);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!signedIn) return;
    const controller = new AbortController();
    request<UserDashboardDto>("/users/me/dashboard", {
      signal: controller.signal,
    })
      .then((result) => {
        if (result.profile.onboardingCompleted === false) {
          router.replace("/onboarding");
          return;
        }
        setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorText(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [signedIn, router]);

  function handleSignOut() {
    clearAuth();
    setData(null);
    router.push("/");
    router.refresh();
  }

  return (
    <>
      <AppHeader active="dashboard" />
      <main id="main" className="dashboard-main">
        {loading && <LoadingState />}
        {error && <ErrorState message={error} retry={() => void load()} />}
        {!loading && !signedIn && (
          <>
            <div className="page-heading">
              <div>
                <h1>Your workspace, all together.</h1>
                <p>A little more clarity. A little further every day.</p>
              </div>
            </div>
            <section className="panel signed-out">
              <EmptyState title="Make room for your learning">
                Sign in to access your Lecturer studio or Student workspace. You
                can always join a live lecture without an account.
              </EmptyState>
              <Link className="button primary" href="/login">
                Sign in to your workspace
                <Icon name="arrow" size={18} />
              </Link>
              <Link className="subtle-link" href="/signup">
                Create an account
              </Link>
            </section>
          </>
        )}
        {data &&
          (data.profile.role === "instructor" ? (
            <LecturerDashboard
              data={data}
              setData={setData}
              onReload={load}
              onSignOut={handleSignOut}
            />
          ) : (
            <StudentDashboard
              data={data}
              setData={setData}
              onReload={load}
              onSignOut={handleSignOut}
            />
          ))}
      </main>
    </>
  );
}
