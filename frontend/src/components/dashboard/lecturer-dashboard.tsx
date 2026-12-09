"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  EmptyState,
  ErrorState,
  Icon,
  LanguageSelector,
  PillDot,
  PrimaryActionButton,
} from "../ui";
import { SessionCard } from "../lecture";
import {
  errorText,
  preference,
  readAuth,
  request,
  saveAuth,
  storePreference,
} from "../../lib/client";
import type {
  CreateSessionResponse,
  UserDashboardDto,
  UserProfileDto,
} from "../../lib/api";

export function LecturerDashboard({
  data,
  setData,
  onReload,
  onSignOut,
}: {
  data: UserDashboardDto;
  setData: (next: UserDashboardDto) => void;
  onReload: () => Promise<void>;
  onSignOut: () => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [courseFilter, setCourseFilter] = useState("all");
  const [endingId, setEndingId] = useState<string | null>(null);
  const [endError, setEndError] = useState("");
  const [botTitle, setBotTitle] = useState("");
  const [botUrl, setBotUrl] = useState("");
  const [botBusy, setBotBusy] = useState(false);
  const [botError, setBotError] = useState("");
  const [botRoom, setBotRoom] = useState<CreateSessionResponse | null>(null);
  const [spokenLang, setSpokenLang] = useState(() =>
    preference("source", data.profile.preferredLanguage || "auto"),
  );
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState("");

  const hostedAll = [...data.hostedSessions].sort(
    (a, b) => Date.parse(b.startedAtUtc) - Date.parse(a.startedAtUtc),
  );
  const extractCourse = (title: string) => {
    const match = title.trim().match(/^([A-Za-z]{2,5}[\s-]?\d{2,4})\b/);
    return match ? match[1].replace(/\s+/g, " ").toUpperCase() : "";
  };
  const courseTags = Array.from(
    new Set(hostedAll.map((s) => extractCourse(s.title)).filter(Boolean)),
  );
  const visibleHosted = hostedAll.filter(
    (s) =>
      (filter === "all" || (filter === "live" ? s.isLive : !s.isLive)) &&
      (courseFilter === "all" || extractCourse(s.title) === courseFilter) &&
      `${s.title} ${s.code}`.toLowerCase().includes(query.toLowerCase()),
  );

  const liveCount =
    data.liveHostedCount ?? hostedAll.filter((s) => s.isLive).length;
  const studentsReached =
    data.totalStudentsReached ??
    hostedAll.reduce((sum, s) => sum + s.participantCount, 0);
  const recordingsSaved =
    data.totalRecordingsSaved ??
    hostedAll.filter((s) => s.hasRecording).length;

  async function dispatchBot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!botTitle.trim() || !botUrl.trim()) return;
    setBotBusy(true);
    setBotError("");
    setBotRoom(null);
    try {
      const created = await request<CreateSessionResponse>(
        "/sessions/online-class",
        {
          method: "POST",
          body: JSON.stringify({
            title: botTitle.trim(),
            meetingUrl: botUrl.trim(),
            hostId: data.profile.id,
          }),
        },
      );
      setBotRoom(created);
      setBotTitle("");
      setBotUrl("");
      void onReload();
    } catch (err) {
      setBotError(errorText(err));
    } finally {
      setBotBusy(false);
    }
  }

  async function endHostedSession(sessionId: string) {
    setEndingId(sessionId);
    setEndError("");
    try {
      await request(`/sessions/${sessionId}/end`, { method: "POST" });
      await onReload();
    } catch (err) {
      setEndError(errorText(err));
    } finally {
      setEndingId(null);
    }
  }

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setProfileBusy(true);
    setProfileError("");
    setProfileSaved(false);
    const formValues = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const updated = await request<UserProfileDto>("/users/me/profile", {
        method: "PUT",
        body: JSON.stringify({
          ...data.profile,
          ...formValues,
          preferredLanguage: spokenLang,
        }),
      });
      const auth = readAuth();
      if (auth) saveAuth({ ...auth, user: updated });
      setData({ ...data, profile: updated });
      storePreference("source", spokenLang);
      setProfileSaved(true);
    } catch (err) {
      setProfileError(errorText(err));
    } finally {
      setProfileBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Hello, {data.profile.firstName}.</h1>
          <p>
            {data.profile.department || data.profile.institution
              ? [data.profile.department, data.profile.institution]
                  .filter(Boolean)
                  .join(" · ")
              : "Lecturer Broadcast Workspace"}
          </p>
        </div>
        <div className="pill-switch">
          <Link href="/host" className="button primary">
            Host a lecture
            <Icon name="mic" size={15} />
          </Link>
        </div>
      </div>

      <section className="stat-grid" aria-label="Teaching overview">
        {[
          [data.totalSessionsHosted, "Lectures hosted"],
          [liveCount, "Live right now"],
          [studentsReached, "Students reached"],
          [recordingsSaved, "Recordings saved"],
        ].map(([n, label]) => (
          <div key={label}>
            <strong className="num">{n}</strong>
            <span>{label}</span>
          </div>
        ))}
      </section>

      <div className="dashboard-grid">
        <div>
          <section className="panel" style={{ marginBottom: 24 }}>
            <div className="section-heading">
              <h2>Connect an online class</h2>
              <span>Zoom · Google Meet · Teams</span>
            </div>
            <p className="muted" style={{ marginBottom: 14 }}>
              Teaching remotely? Attach Levvy to your meeting link so students
              receive live captions, translations, and a saved recording.
            </p>
            <form onSubmit={dispatchBot}>
              <div className="form-row">
                <label>
                  Lecture title
                  <input
                    required
                    maxLength={200}
                    value={botTitle}
                    onChange={(e) => setBotTitle(e.target.value)}
                    placeholder="e.g. CSC 319 Distributed Systems"
                  />
                </label>
                <label>
                  Meeting URL
                  <input
                    type="url"
                    required
                    value={botUrl}
                    onChange={(e) => setBotUrl(e.target.value)}
                    placeholder="https://zoom.us/j/... or meet.google.com/..."
                  />
                </label>
              </div>
              {botError && <ErrorState message={botError} />}
              <div className="pill-switch">
                <PrimaryActionButton disabled={botBusy}>
                  {botBusy ? "Connecting room…" : "Connect online class"}
                  <PillDot />
                </PrimaryActionButton>
              </div>
            </form>
            {botRoom && (
              <div className="notice" role="status">
                Class room ready! Code:{" "}
                <strong className="num">{botRoom.code}</strong> ·{" "}
                <Link href={`/host?code=${encodeURIComponent(botRoom.code)}`}>
                  Manage in Host Studio →
                </Link>
              </div>
            )}
          </section>

          <section>
            <div className="section-heading">
              <h2>Your hosted lectures</h2>
              <span>{visibleHosted.length} lecturer rooms</span>
            </div>
            <div className="search-row">
              <label className="search-input">
                <Icon name="search" size={18} />
                <input
                  aria-label="Search hosted lectures"
                  placeholder="Find a lecture title or room code"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <select
                aria-label="Filter hosted lectures"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">All lectures</option>
                <option value="live">Live now</option>
                <option value="ended">Ended</option>
              </select>
            </div>
            {courseTags.length > 0 && (
              <div
                className="course-pills"
                role="group"
                aria-label="Filter by course code"
                style={{ marginBottom: 14 }}
              >
                <button
                  type="button"
                  className={`course-pill${courseFilter === "all" ? " active" : ""}`}
                  aria-pressed={courseFilter === "all"}
                  onClick={() => setCourseFilter("all")}
                >
                  All courses
                </button>
                {courseTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={`course-pill num${courseFilter === tag ? " active" : ""}`}
                    aria-pressed={courseFilter === tag}
                    onClick={() => setCourseFilter(tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
            {endError && <ErrorState message={endError} />}
            {visibleHosted.length > 0 ? (
              <div className="session-grid">
                {visibleHosted.map((s) => (
                  <SessionCard
                    key={s.id}
                    title={s.title}
                    code={s.code}
                    live={s.isLive}
                    hosted
                    participantCount={s.participantCount}
                    hasRecording={s.hasRecording}
                    ending={endingId === s.id}
                    onEnd={() => void endHostedSession(s.id)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState title="Ready when you are">
                Create a lecture room in the Host Studio to share a code with
                your students.
              </EmptyState>
            )}
          </section>
        </div>

        <aside className="panel profile-panel">
          <div className="section-heading">
            <h2>Account</h2>
            <button type="button" className="text-button" onClick={onSignOut}>
              Sign out
            </button>
          </div>
          <p className="muted" style={{ marginBottom: 16 }}>
            {data.profile.email} · Lecturer ·{" "}
            {data.profile.authProvider === "google" ? "Google" : "Email"}
          </p>
          <h3>Studio defaults</h3>
          <form onSubmit={saveProfile}>
            <div className="form-row">
              <label>
                First name
                <input
                  required
                  name="firstName"
                  defaultValue={data.profile.firstName}
                />
              </label>
              <label>
                Last name
                <input
                  required
                  name="lastName"
                  defaultValue={data.profile.lastName}
                />
              </label>
            </div>
            <label>
              Institution
              <input
                name="institution"
                defaultValue={data.profile.institution || ""}
              />
            </label>
            <label>
              Department
              <input
                name="department"
                defaultValue={data.profile.department || ""}
              />
            </label>
            <LanguageSelector
              label="Default spoken lecture language"
              caption="Deepgram Nova-3"
              value={spokenLang}
              onChange={(v) => {
                setSpokenLang(v);
                storePreference("source", v);
              }}
              includeAuto
            />
            {profileError && <ErrorState message={profileError} />}
            <PrimaryActionButton disabled={profileBusy}>
              {profileBusy ? "Saving…" : "Save studio defaults"}
            </PrimaryActionButton>
            <p role="status">
              {profileSaved ? "Your studio defaults are saved." : ""}
            </p>
          </form>
        </aside>
      </div>
    </>
  );
}
