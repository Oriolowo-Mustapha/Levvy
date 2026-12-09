"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AppHeader,
  BrowserReady,
  AudioVisualizer,
  CopyButton,
  ConnectionIndicator,
  ErrorState,
  Icon,
  LanguageSelector,
  LevelDots,
  PillDot,
  PrimaryActionButton,
  RecordingStatus,
  RecordingTimer,
  SecondaryActionButton,
} from "../../components/ui";
import { JoinQr } from "../../components/join-qr";
import { useLecture } from "../../lib/use-lecture";
import { useRecorder } from "../../lib/use-recorder";
import {
  errorText,
  preference,
  readAuth,
  request,
  storePreference,
  uploadAndTranscribeAudio,
  uploadAudio,
} from "../../lib/client";
import {
  formatMmSs,
  type CreateSessionResponse,
  type SessionSummaryResponse,
} from "../../lib/api";

const SUPPORTED_AUDIO_EXTENSIONS = /\.(webm|mp3|wav|m4a|mp4|ogg|flac)$/i;

export default function HostPage() {
  return (
    <BrowserReady>
      <Suspense fallback={null}>
        <HostRouter />
      </Suspense>
    </BrowserReady>
  );
}

function HostRouter() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const codeParam = searchParams.get("code")?.trim().toUpperCase() || "";
  const [resetEpoch, setResetEpoch] = useState(0);

  useEffect(() => {
    function handleNewHost() {
      setResetEpoch((n) => n + 1);
      if (window.location.search) {
        router.replace("/host");
      }
    }
    window.addEventListener("levvy:new-host", handleNewHost);
    return () => window.removeEventListener("levvy:new-host", handleNewHost);
  }, [router]);

  return (
    <HostContent
      key={`${codeParam || "new"}-${resetEpoch}`}
      initialCode={codeParam}
      onNewHost={() => {
        setResetEpoch((n) => n + 1);
        router.replace("/host");
      }}
    />
  );
}

function HostContent({
  initialCode,
  onNewHost,
}: {
  initialCode: string;
  onNewHost: () => void;
}) {
  const [created, setCreated] = useState<CreateSessionResponse | null>(null);
  const [title, setTitle] = useState("");
  const [source, setSource] = useState(() => preference("source", "en"));
  const [target, setTarget] = useState(() => preference("language", "fr"));
  const [audioSource, setAudioSource] = useState<"mic" | "tab" | "upload">(
    "mic",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [uploadNote, setUploadNote] = useState("");
  const [ended, setEnded] = useState(false);
  const auth = readAuth();
  const signedIn = !!auth;
  const isStudent = auth?.user.role === "student";
  const [hasPending, setHasPending] = useState(false);
  const link = created ? `${location.origin}/session/${created.code}` : "";
  const [confirm, setConfirm] = useState(false);
  const [projector, setProjector] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const projectorDialog = useRef<HTMLDialogElement>(null);
  const pendingBlob = useRef<Blob | null>(null);
  const lecture = useLecture(created?.code || "", target, "host");
  const recorder = useRecorder(lecture.send, source);
  const transcriptBox = useRef<HTMLDivElement>(null);
  const tabSupported =
    typeof navigator !== "undefined" &&
    !!navigator.mediaDevices?.getDisplayMedia;

  useEffect(() => {
    if (!initialCode) return;
    let cancelled = false;
    void request<SessionSummaryResponse>(
      `/sessions/${encodeURIComponent(initialCode)}`,
    )
      .then((summary) => {
        if (cancelled) return;
        setCreated({ sessionId: summary.id, code: summary.code });
        setTitle(summary.title);
        setEnded(!summary.isLive);
      })
      .catch((e) => {
        if (!cancelled) setError(errorText(e));
      });
    return () => {
      cancelled = true;
    };
  }, [initialCode]);
  useEffect(() => {
    const el = transcriptBox.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [lecture.lines.length]);
  useEffect(() => {
    if (confirm) dialog.current?.showModal();
    else dialog.current?.close();
  }, [confirm]);
  useEffect(() => {
    if (projector) projectorDialog.current?.showModal();
    else projectorDialog.current?.close();
  }, [projector]);
  useEffect(() => {
    function beforeUnload(e: BeforeUnloadEvent) {
      if (recorder.recording || pendingBlob.current) {
        e.preventDefault();
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [recorder.recording]);
  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const auth = readAuth();
      if (!auth) throw new Error("Sign in before hosting a lecture.");
      const data = await request<CreateSessionResponse>("/sessions", {
        method: "POST",
        body: JSON.stringify({ title, hostId: auth.user.id }),
      });
      setCreated(data);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!created) return;
    setBusy(true);
    setError("");
    try {
      const blob = pendingBlob.current || (await recorder.stop());
      if (!blob?.size) throw new Error("There is no recording to save yet.");
      pendingBlob.current = blob;
      setHasPending(true);
      await uploadAudio(created.sessionId, blob);
      pendingBlob.current = null;
      setHasPending(false);
      setSaved(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function end() {
    if (!created) return;
    setConfirm(false);
    setBusy(true);
    setError("");
    try {
      const blob = pendingBlob.current || (await recorder.stop());
      if (blob?.size) {
        pendingBlob.current = blob;
        setHasPending(true);
        await uploadAudio(created.sessionId, blob);
        pendingBlob.current = null;
        setHasPending(false);
        setSaved(true);
      }
      await lecture.drainAudio();
      await request(`/sessions/${created.sessionId}/end`, { method: "POST" });
      setEnded(true);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File | undefined) {
    if (!file || !created) return;
    setBusy(true);
    setError("");
    setUploadNote("Uploading and transcribing audio…");
    try {
      const isSupportedType =
        !file.type ||
        file.type.startsWith("audio/") ||
        file.type === "video/webm" ||
        file.type === "video/mp4";
      if (!isSupportedType && !SUPPORTED_AUDIO_EXTENSIONS.test(file.name)) {
        throw new Error(
          "Choose a supported audio file (WebM, MP3, WAV, M4A, MP4, OGG, or FLAC).",
        );
      }
      const res = await uploadAndTranscribeAudio(created.sessionId, file, source);
      if (Array.isArray(res.segments) && res.segments.length > 0) {
        lecture.appendLines(
          res.segments.map((s, idx) => ({
            offsetMs: s.offsetMs,
            text: s.text,
            isCurrent: idx === res.segments.length - 1,
          })),
        );
      }
      setSaved(true);
      setUploadNote(
        res.segmentCount > 0
          ? `Saved "${file.name}" and transcribed ${res.segmentCount} segments.`
          : `Saved "${file.name}". No spoken words detected in audio.`,
      );
    } catch (e) {
      setUploadNote("");
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const locked = recorder.recording || busy;
  const errors = [error, recorder.error, lecture.error].filter(Boolean);
  if (isStudent)
    return (
      <>
        <AppHeader active="host" />
        <main id="main" className="home-top">
          <section className="home-hero">
            <AudioVisualizer hero />
            <h1>
              Lecturer Studio
              <span>Lecturer Accounts Only</span>
            </h1>
            <p>
              You are signed in with a Student account. Hosting live lectures
              and managing broadcast rooms is reserved for Lecturer accounts.
            </p>
          </section>
          <div className="pill-switch">
            <Link className="button primary" href="/dashboard">
              Back to Student Dashboard
              <PillDot />
            </Link>
            <Link className="button secondary" href="/">
              Join a lecture
              <Icon name="headphones" size={15} />
            </Link>
          </div>
        </main>
      </>
    );
  if (!created)
    return (
      <>
        <AppHeader active="host" />
        <main id="main" className="home-top">
          <section className="home-hero">
            <AudioVisualizer hero />
            <h1>
              Host a Lecture
              <span>Everyone Can Follow</span>
            </h1>
            <p>
              Name your lecture and we’ll open a room your students can join
              from any phone or laptop.
            </p>
          </section>
          {!signedIn && (
            <div className="notice">
              Hosting requires an account. <Link href="/login">Sign in</Link> or{" "}
              <Link href="/signup">create an account</Link> to begin.
            </div>
          )}
          <form className="composer-card" onSubmit={create}>
            <LanguageSelector
              label="Spoken lecture language"
              caption="Speaker language"
              value={source}
              onChange={(v) => {
                setSource(v);
                storePreference("source", v);
              }}
              includeAuto
            />
            <label className="entry-box">
              <span className="entry-label">Lecture title</span>
              <input
                required
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Introduction to microeconomics"
              />
            </label>
            {errors.map((message, i) => (
              <ErrorState key={i} message={message} />
            ))}
            <div className="pill-switch">
              <Link className="button secondary" href="/dashboard">
                My lectures
                <Icon name="history" size={15} />
              </Link>
              <PrimaryActionButton disabled={busy || !signedIn}>
                {busy ? "Creating…" : "Create lecture room"}
                <PillDot />
              </PrimaryActionButton>
            </div>
          </form>
        </main>
      </>
    );
  const fullTranscript = lecture.lines
    .map((line) => line.text)
    .filter(Boolean)
    .join(" ");
  return (
    <>
      <AppHeader active="host" />
      <main id="main" className="host-main">
        <section className="host-console" aria-labelledby="host-title">
          <div className="listening-head">
            <RecordingStatus
              state={
                ended
                  ? "Lecture ended"
                  : recorder.paused
                    ? "Paused"
                    : recorder.recording
                      ? "On air — Listening…"
                      : recorder.state
              }
              recording={
                recorder.recording && !recorder.paused && recorder.level > 0.01
              }
            />
            <div className="host-header-meta">
              <span className="host-stat-pill">
                <strong className="num">
                  {lecture.session?.participantCount ?? 0}
                </strong>{" "}
                students
              </span>
              <span className="host-stat-pill">
                <strong className="num">{lecture.lines.length}</strong> segments
              </span>
              <ConnectionIndicator state={lecture.connection} />
            </div>
          </div>

          <div className="host-stage-card">
            <div className="host-stage-top">
              <div>
                <span className="host-kicker">Lecturer broadcast console</span>
                <h1 id="host-title" className="host-stage-title">
                  {title}
                </h1>
              </div>
              <div className="recording-readout">
                <RecordingTimer ms={recorder.elapsed} />
              </div>
            </div>

            <div className="host-meter-row">
              <AudioVisualizer
                level={recorder.paused ? 0 : recorder.level}
              />
              <LevelDots
                level={
                  recorder.recording && !recorder.paused ? recorder.level : 0
                }
              />
              <span className="muted">
                {recorder.paused
                  ? "Recording paused — resume whenever you are ready"
                  : recorder.level > 0.01
                    ? "Voice detected"
                    : recorder.recording
                      ? "Listening for speech…"
                      : "Microphone is off"}
              </span>
            </div>

            {audioSource === "upload" ? (
              <label className="upload-label">
                Choose audio recording (WebM, MP3, WAV, M4A, OGG)
                <input
                  type="file"
                  accept="audio/*,.webm,.mp3,.wav,.m4a,.mp4,.ogg,.flac"
                  disabled={busy || ended}
                  onChange={(e) => void upload(e.target.files?.[0])}
                />
                <small>
                  {uploadNote ||
                    "Uploads playback audio and transcribes it into captions & study packs."}
                </small>
              </label>
            ) : (
              <div className="listening-bar">
                {!recorder.recording ? (
                  <PrimaryActionButton
                    disabled={
                      busy ||
                      ended ||
                      saved ||
                      lecture.connection !== "Connected"
                    }
                    onClick={() => void recorder.start(audioSource)}
                  >
                    Start recording
                    <PillDot />
                  </PrimaryActionButton>
                ) : (
                  <PrimaryActionButton
                    disabled={busy || ended || saved}
                    onClick={() =>
                      recorder.paused ? recorder.resume() : recorder.pause()
                    }
                  >
                    <Icon
                      name={recorder.paused ? "play" : "pause"}
                      size={14}
                    />
                    {recorder.paused ? "Resume recording" : "Pause recording"}
                  </PrimaryActionButton>
                )}
                <button
                  type="button"
                  className="button secondary"
                  aria-label="Stop & save recording"
                  disabled={
                    busy ||
                    ended ||
                    (!recorder.recording &&
                      !hasPending &&
                      recorder.elapsed === 0) ||
                    saved
                  }
                  onClick={() => void save()}
                >
                  <Icon name="stop" size={13} />
                  {busy ? "Saving…" : saved ? "Saved" : "Stop & save"}
                </button>
              </div>
            )}

            <p className="asr-status" role="status">
              {uploadNote
                ? uploadNote
                : saved
                  ? "Recording saved. End the lecture when you are ready to generate the study pack."
                  : recorder.paused
                    ? "Paused — audio chunks are not being sent while paused."
                    : audioSource === "tab" && !tabSupported
                      ? "Tab audio sharing is only available on desktop browsers. Switch to Microphone or Upload on this device."
                      : lecture.asrStatus !== "Waiting for audio"
                        ? lecture.asrStatus
                        : lecture.lastCaption
                          ? "Live captions streaming to your students."
                          : recorder.recording
                            ? "Processing audio — awaiting first captions."
                            : "Audio permission is requested only when you start."}
            </p>
            {errors.map((message, i) => (
              <ErrorState key={i} message={message} />
            ))}
          </div>

          <section
            className="host-transcript-card"
            aria-label="Live speaker transcript"
          >
            <div className="section-heading">
              <h2>What students are seeing (live transcript)</h2>
              <div className="host-transcript-actions">
                <span className="muted num">
                  {lecture.lines.length} segments
                </span>
                {fullTranscript && <CopyButton text={fullTranscript} />}
              </div>
            </div>
            <div ref={transcriptBox} className="host-transcript-stream">
              {lecture.lines.length === 0 ? (
                <p className="muted">
                  Your live transcript will appear here continuously as you
                  speak, so you can verify everything students are reading.
                </p>
              ) : (
                lecture.lines.map((line, idx) => (
                  <div
                    key={line.offsetMs}
                    className={`host-transcript-line${idx === lecture.lines.length - 1 ? " latest" : ""}`}
                  >
                    <time className="num">{formatMmSs(line.offsetMs)}</time>
                    <span>{line.text}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        </section>
        <aside className="host-controls">
          <section className="panel join-details">
            <h2>Invite your students</h2>
            <div className="room-code">
              <strong className="num">{created.code}</strong>
              <CopyButton text={created.code} />
            </div>
            <div className="join-link">
              <span>{link}</span>
              <CopyButton text={link} />
            </div>
            <JoinQr url={link} />
            <div className="pill-switch" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="button secondary small"
                onClick={() => setProjector(true)}
              >
                <Icon name="expand" size={14} />
                Projector mode
              </button>
            </div>
            <p className="muted">
              {lecture.session?.participantCount ?? 0} participants in this room
            </p>
          </section>
          <section className="panel source-panel">
            <h2>Speech language</h2>
            <LanguageSelector
              label="Spoken lecture language"
              caption="Deepgram Nova-3"
              value={source}
              onChange={(v) => {
                if (!locked) {
                  setSource(v);
                  storePreference("source", v);
                }
              }}
              disabled={locked || ended}
              includeAuto
            />
          </section>
          <section className="panel source-panel">
            <h2>Audio source</h2>
            <div className="source-options">
              {(
                [
                  ["mic", "mic", "Microphone", "All devices (in-person)"],
                  [
                    "tab",
                    "monitor",
                    "Browser tab",
                    tabSupported
                      ? "Share a tab with audio"
                      : "Desktop browsers only",
                  ],
                  [
                    "upload",
                    "upload",
                    "Upload",
                    "Audio file (WebM, MP3, WAV, M4A)",
                  ],
                ] as const
              ).map(([id, icon, label, description]) => (
                <button
                  type="button"
                  key={id}
                  className={audioSource === id ? "selected" : ""}
                  disabled={locked || ended}
                  onClick={() => setAudioSource(id)}
                  aria-pressed={audioSource === id}
                >
                  <span className="icon-chip">
                    <Icon name={icon} size={15} />
                  </span>
                  <span>
                    <strong>{label}</strong>
                    <small>{description}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
          <SecondaryActionButton
            disabled={busy || ended}
            onClick={() => setConfirm(true)}
          >
            {ended ? "Lecture ended" : "End lecture"}
          </SecondaryActionButton>
          {ended && (
            <section className="panel" aria-label="Lecture wrap-up">
              <h2>Lecture wrapped up</h2>
              <p className="muted">
                Recording and transcript are saved. Students in room{" "}
                <strong className="num">{created.code}</strong> can now access
                their study pack and flashcards.
              </p>
              <div className="pill-switch" style={{ marginTop: 12 }}>
                <Link className="button primary" href="/dashboard">
                  Back to dashboard
                  <PillDot />
                </Link>
                <button
                  type="button"
                  className="button secondary"
                  onClick={onNewHost}
                >
                  Host new lecture
                </button>
                <Link
                  className="button secondary"
                  href={`/session/${created.code}`}
                >
                  View session
                </Link>
              </div>
            </section>
          )}
        </aside>
        <dialog
          ref={projectorDialog}
          onCancel={() => setProjector(false)}
          className="projector-dialog"
          aria-labelledby="projector-title"
        >
          <div className="projector-stage">
            <span className="muted">Join live captions &amp; translation</span>
            <h2 id="projector-title">{title}</h2>
            <div className="projector-code">{created.code}</div>
            <JoinQr url={link} size={240} compact />
            <p className="muted" style={{ wordBreak: "break-all" }}>
              {link}
            </p>
            <SecondaryActionButton onClick={() => setProjector(false)}>
              Close projector view
            </SecondaryActionButton>
          </div>
        </dialog>
        <dialog
          ref={dialog}
          onCancel={() => setConfirm(false)}
          className="confirm-dialog"
        >
          <h2>End this lecture?</h2>
          <p>
            We’ll save your recording and request a study pack. Students will
            stop receiving new captions.
          </p>
          <div>
            <SecondaryActionButton onClick={() => setConfirm(false)}>
              Keep teaching
            </SecondaryActionButton>
            <PrimaryActionButton onClick={() => void end()}>
              End & save
            </PrimaryActionButton>
          </div>
        </dialog>
      </main>
    </>
  );
}
