"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  EmptyState,
  ErrorState,
  Icon,
  LanguageSelector,
  PillDot,
  PrimaryActionButton,
  RoomCodeInput,
} from "../ui";
import { SessionCard, StudyPackCard } from "../lecture";
import {
  errorText,
  readAuth,
  request,
  roomPath,
  saveAuth,
  storePreference,
} from "../../lib/client";
import type {
  CreateSessionResponse,
  JoinSessionResponse,
  UserDashboardDto,
  UserProfileDto,
} from "../../lib/api";

export function StudentDashboard({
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
  const router = useRouter();
  const [roomCode, setRoomCode] = useState("");
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [botTitle, setBotTitle] = useState("");
  const [botUrl, setBotUrl] = useState("");
  const [botBusy, setBotBusy] = useState(false);
  const [botError, setBotError] = useState("");
  const [botRoom, setBotRoom] = useState<CreateSessionResponse | null>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState("");

  const attendedAll = [...data.attendedSessions].sort(
    (a, b) => Date.parse(b.startedAtUtc) - Date.parse(a.startedAtUtc),
  );
  const visibleAttended = attendedAll.filter(
    (s) =>
      (filter === "all" || (filter === "live" ? s.isLive : !s.isLive)) &&
      `${s.title} ${s.code}`.toLowerCase().includes(query.toLowerCase()),
  );
  const liveCount = attendedAll.filter((s) => s.isLive).length;

  async function quickJoin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = roomCode.trim().toUpperCase();
    if (!trimmed) {
      setJoinError("Enter the 6-character lecture room code.");
      return;
    }
    setJoinBusy(true);
    setJoinError("");
    try {
      const joined = await request<JoinSessionResponse>(
        `${roomPath(trimmed)}/join`,
        {
          method: "POST",
          body: JSON.stringify({
            displayName: data.profile.firstName || "Student",
            preferredLanguage: data.profile.preferredLanguage || "en",
          }),
        },
      );
      sessionStorage.setItem(
        `levvy.participant.${trimmed}`,
        joined.participantId,
      );
      router.push(`/session/${encodeURIComponent(trimmed)}`);
    } catch (err) {
      setJoinError(errorText(err));
      setJoinBusy(false);
    }
  }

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
        }),
      });
      const auth = readAuth();
      if (auth) saveAuth({ ...auth, user: updated });
      setData({ ...data, profile: updated });
      storePreference("language", updated.preferredLanguage);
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
              : "Your learning, all together."}
          </p>
        </div>
        <div className="pill-switch">
          <Link href="/" className="button primary">
            Join a lecture
            <PillDot />
          </Link>
        </div>
      </div>

      <section className="stat-grid" aria-label="Learning overview">
        {[
          [data.totalSessionsAttended, "Lectures attended"],
          [liveCount, "Live classes"],
          [data.totalQuestionsAsked, "Questions explored"],
          [data.totalStudyPacksAvailable, "Study packs ready"],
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
              <h2>Quick join a live room</h2>
              <span>Enter 6-character code</span>
            </div>
            <form onSubmit={quickJoin} className="quick-join-row">
              <RoomCodeInput value={roomCode} onChange={setRoomCode} />
              <PrimaryActionButton disabled={joinBusy}>
                {joinBusy ? "Joining…" : "Join room"}
                <PillDot />
              </PrimaryActionButton>
            </form>
            {joinError && <ErrorState message={joinError} />}
          </section>

          <section className="panel" style={{ marginBottom: 24 }}>
            <div className="section-heading">
              <h2>Send Levvy to a class meeting</h2>
              <span>Zoom · Google Meet · Teams</span>
            </div>
            <p className="muted" style={{ marginBottom: 14 }}>
              Got a meeting link from your lecturer? Paste it below so Levvy
              joins to capture live captions, translations, and your study pack.
            </p>
            <form onSubmit={dispatchBot}>
              <div className="form-row">
                <label>
                  Class title
                  <input
                    required
                    maxLength={200}
                    value={botTitle}
                    onChange={(e) => setBotTitle(e.target.value)}
                    placeholder="e.g. CSC 301 Algorithms"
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
                  {botBusy ? "Dispatching bot…" : "Send Levvy bot"}
                  <PillDot />
                </PrimaryActionButton>
              </div>
            </form>
            {botRoom && (
              <div className="notice" role="status">
                Bot dispatched! Room code:{" "}
                <strong className="num">{botRoom.code}</strong> ·{" "}
                <Link href={`/session/${botRoom.code}`}>
                  Open live captions →
                </Link>
              </div>
            )}
          </section>

          <section>
            <div className="section-heading">
              <h2>Joined lectures</h2>
              <span>{visibleAttended.length} in your workspace</span>
            </div>
            <div className="search-row">
              <label className="search-input">
                <Icon name="search" size={18} />
                <input
                  aria-label="Search joined lectures"
                  placeholder="Find a lecture or room code"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <select
                aria-label="Filter joined lectures"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">All lectures</option>
                <option value="live">In progress</option>
                <option value="ended">Past lectures</option>
              </select>
            </div>
            {visibleAttended.length > 0 ? (
              <div className="session-grid">
                {visibleAttended.map((s) => (
                  <SessionCard
                    key={s.id}
                    title={s.title}
                    code={s.code}
                    live={s.isLive}
                    participantCount={s.participantCount}
                    hasRecording={s.hasRecording}
                  >
                    {s.hasStudyPack && (
                      <Link href={`/session/${s.code}/pack`}>Study pack</Link>
                    )}
                  </SessionCard>
                ))}
              </div>
            ) : (
              <EmptyState title="Your next lecture is waiting">
                Join a live lecture with a room code to start building your
                notes and study packs.
              </EmptyState>
            )}
          </section>

          <section className="study-section">
            <div className="section-heading">
              <h2>Study packs</h2>
              <span>{data.studyPacks.length} ready</span>
            </div>
            <div className="session-grid">
              {data.studyPacks.map((pack) => (
                <StudyPackCard
                  key={pack.studyPackId}
                  title={pack.sessionTitle}
                  code={pack.sessionCode}
                >
                  <p>{pack.flashcardCount} flashcards · Source-linked notes</p>
                </StudyPackCard>
              ))}
            </div>
            {!data.studyPacks.length && (
              <EmptyState title="Your study shelf starts here">
                Study packs appear once a lecture concludes and generation
                finishes.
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
            {data.profile.email} · Student ·{" "}
            {data.profile.authProvider === "google" ? "Google" : "Email"}
          </p>
          <h3>Preferences</h3>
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
              value={data.profile.preferredLanguage}
              onChange={(v) =>
                setData({
                  ...data,
                  profile: { ...data.profile, preferredLanguage: v },
                })
              }
            />
            <input
              type="hidden"
              name="preferredLanguage"
              value={data.profile.preferredLanguage}
            />
            <label>
              Caption size
              <select
                name="captionFontSize"
                defaultValue={data.profile.captionFontSize}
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
                name="accessibilityMode"
                defaultValue={data.profile.accessibilityMode}
              >
                <option value="standard">Standard</option>
                <option value="deaf_hoh">Deaf / hard of hearing</option>
                <option value="international">International student</option>
              </select>
            </label>
            {profileError && <ErrorState message={profileError} />}
            <PrimaryActionButton disabled={profileBusy}>
              {profileBusy ? "Saving…" : "Save preferences"}
            </PrimaryActionButton>
            <p role="status">
              {profileSaved ? "Your preferences are saved." : ""}
            </p>
          </form>
        </aside>
      </div>
    </>
  );
}
