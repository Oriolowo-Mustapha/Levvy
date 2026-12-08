# Levvy

**Live lectures, in every language, with playable receipts.**

**Live app:** [https://levvy.tech](https://levvy.tech) · **Docs:** [`docs/`](./docs/README.md)

Levvy is a real-time accessibility and study companion for live lectures. Lecturers stream audio from any device in one click; students join with a 6-character room code to read live captions and real-time translated subtitles, hear translated speech aloud, ask questions strictly grounded in the lecture transcript, and review post-class study packs and flashcards anchored to playable `[mm:ss]` audio receipts.

---

## Key Features

- **Real-Time Live Captions (Sentence-Complete):** Streams audio chunks over WebSockets directly to **Deepgram Nova-3** (with smart formatting, speaker diarization, and language auto-detection) and automatic circuit-breaker failover to **Groq Whisper** (`whisper-large-v3-turbo`). Mid-sentence fragments are merged into readable sentences before broadcast.
- **Live Multilingual Translation & Full-Screen View:** Translates captions in parallel for every active viewer language using **Groq (`openai/gpt-oss-120b`**, fallback **`openai/gpt-oss-20b`**), backfills historical transcript translations when switching languages, and supports distraction-free full-screen caption mode.
- **Listen in Your Language (TTS):** Students can play back original or translated captions aloud via **Deepgram Aura-2** (`POST /sessions/{code}/speak`) with automatic language-to-voice resolution (`en`, `es`, `fr`, `de`, `it`, `ja`, `nl`).
- **Grounded "Ask Levvy" Q&A (`cite-or-say-not-covered`):** Every answer is deterministically verified by `GroundingVerifier` against actual `TranscriptSegment.OffsetMs` values (`±500ms`). Clicking any `[mm:ss]` receipt chip seeks the recorded lecture audio to that exact second; if a topic was not taught, Levvy honestly returns `not_covered`.
- **Study Packs, Topic Chapters & Flashcards:** Ending a lecture queues automatic generation (plus on-demand `POST /sessions/{code}/pack/generate`) of a cited summary, topic chapters (`StudyPackPart`), and keyboard-accessible flip flashcards — each tied to a playable recording offset.
- **All 3 Host Audio Sources Across Devices:**
  - **Microphone:** Cross-device capture supporting WebM/Opus (Chromium/Firefox/Android) and MP4/AAC (iOS/macOS Safari), with pause/resume and live Web Audio metering.
  - **Browser Tab:** Desktop `getDisplayMedia` capture for online classes and presentations.
  - **Upload & Transcribe:** Upload existing `WebM`, `MP3`, `WAV`, `M4A`, `MP4`, `OGG`, or `FLAC` lecture recordings (`POST /sessions/{id}/audio/transcribe`) to save playback audio, generate timestamped captions, and broadcast to the room.
- **Online Meeting Bot (Optional):** Connect Google Meet, Zoom, or Microsoft Teams URLs via Meeting BaaS v2 / Recall.ai webhooks into the same caption pipeline.
- **Role-Aware Dashboards & Persistent Auth:** Email/password and Google Sign-In with 7-day "Keep me signed in" sessions, separating **Hosted by you** from **Joined lectures** on `/dashboard`.

---

## Architecture Overview

```mermaid
flowchart LR
    Host["Host Studio (/host)\nMic · Tab · Upload"] -- "Scoped WS Ticket\n+ Binary Audio Chunks" --> Hub["Levvy.Api (.NET 10)\nWebSocket Hot Pipe"]
    Hub -- "Primary ASR" --> DG["Deepgram Nova-3 / Aura-2"]
    DG -. "Circuit-Breaker Failover" .-> Groq["Groq Cloud\nopenai/gpt-oss-120b\nwhisper-large-v3-turbo"]
    Hub -- "Parallel Translations" --> Groq
    Hub -- "Live Captions & Translations" --> Student["Student Workspace\n(/session/[code] & /pack)"]
    Hub -- "Out-of-Band Jobs" --> HF["Hangfire Worker"]
    HF --> PG[("Vultr Managed PostgreSQL\n(EF Core Npgsql)")]
    Hub -- "Streamed SigV4 PUT/GET" --> S3[("Vultr Object Storage\n(S3 Recordings)")]
```

### Non-Negotiable Product & Engineering Rules

1. **Cite or say `not_covered`:** Every Q&A answer, summary bullet, topic chapter, and flashcard must anchor to a real `TranscriptSegment.OffsetMs` in the session or honestly report `not_covered`.
2. **Hot Audio Pipe Bypasses MediatR:** Binary audio chunks stream straight from `LectureSessionHub` to `IAsrStreamer` and broadcast immediately; PostgreSQL persistence runs asynchronously via Hangfire (`CaptionPersistenceJob`) using idempotent append-only inserts.
3. **Scoped Single-Use Host WebSocket Tickets:** Hosts authenticate over HTTPS (`POST /sessions/{id}/ws-ticket`) to obtain a 30-second single-use ticket; user JWTs never appear in WebSocket URLs.
4. **Zero-Buffer Audio Streaming:** Lecture recordings stream to and from Vultr Object Storage using AWS SigV4 `UNSIGNED-PAYLOAD` uploads and HTTP `206 Partial Content` range responses.

---

## Repository Structure

```text
Levvy/
├── backend/
│   ├── Levvy.slnx
│   ├── .env.example
│   ├── src/
│   │   ├── Levvy.Domain/          # Core entities & Result/Error primitives (zero dependencies)
│   │   ├── Levvy.Application/     # MediatR CQRS commands/queries/events, FluentValidation, interfaces
│   │   ├── Levvy.Infrastructure/  # EF Core (Npgsql), Deepgram, Groq, GroundingVerifier, Vultr S3, Hangfire
│   │   └── Levvy.Api/             # ASP.NET Core Minimal APIs, /ws/{sessionId} hub, auth & DI wiring
│   └── tests/
│       └── Levvy.Tests/           # xUnit suite (grounding, ASR/LLM, EF persistence, WS tickets, auth)
├── frontend/                      # Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4
│   ├── src/app/                   # /, /host, /session/[code], /session/[code]/pack, /dashboard, /login, /signup
│   ├── src/components/            # Reusable UI, audio visualizer, lecture workspace, auth & QR components
│   ├── src/lib/                   # Typed API client, useLecture (WS/REST), useRecorder (cross-device audio)
│   └── tests/lecture.spec.ts      # Playwright E2E + responsive matrix + axe WCAG 2.2 AA scans
├── docs/                          # Full engineering documentation, Mermaid diagrams, ADRs, runbook & slides
└── .github/workflows/             # Backend CI, Frontend CI, and Vultr Compute CD pipeline
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | Next.js 16.4 (App Router, Standalone), React 19, TypeScript 5, Tailwind CSS 4 |
| **Backend** | ASP.NET Core (.NET 10) Minimal APIs, WebSockets, MediatR, FluentValidation, Hangfire |
| **Database** | PostgreSQL via EF Core + `Npgsql` (**Vultr Managed PostgreSQL** in production) |
| **Object Storage** | **Vultr Object Storage** (S3-compatible SigV4 streaming, local filesystem fallback in dev) |
| **Speech (STT & TTS)** | **Deepgram** (`nova-3` ASR with diarization + `aura-2` multilingual TTS), **Groq** `whisper-large-v3-turbo` fallback |
| **LLM (Translation, Q&A, Packs)** | **Groq Cloud** (`openai/gpt-oss-120b` primary, `openai/gpt-oss-20b` fallback) |
| **Hosting & CI/CD** | **Vultr Compute** + GitHub Actions (`.github/workflows/deploy-vultr.yml`) |

---

## Quick Start (Local Development)

### Prerequisites
- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [Node.js 22+](https://nodejs.org/)
- PostgreSQL (local or Vultr Managed PostgreSQL)
- API keys for [Deepgram](https://console.deepgram.com) and [Groq](https://console.groq.com)

### 1. Run the Backend API

```bash
cp backend/.env.example backend/.env
# Fill in DATABASE_URL, DEEPGRAM_API_KEY, GROQ_API_KEY, and JWT_SECRET (min 32 chars)

dotnet run --project backend/src/Levvy.Api
```

The API runs on `http://localhost:5000`, automatically applies EF Core migrations at startup, and exposes OpenAPI docs at `/swagger` and health check at `/health`.

### 2. Run the Frontend

```bash
cd frontend
cp .env.example .env.local
# Default .env.local points to http://localhost:5000 and ws://localhost:5000

npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). See [`frontend/README.md`](./frontend/README.md) for frontend-specific configuration and production standalone commands.

---

## Testing & Verification

### Backend (xUnit)

```bash
dotnet build backend/Levvy.slnx --configuration Release
dotnet test backend/Levvy.slnx --configuration Release --no-build
```

Covers grounding verification, sentence-complete caption merging, topic chapter parts, Deepgram Nova-3 / Aura-2 & Groq failover, magic-byte audio format detection, EF Core persistence, single-use WebSocket tickets, auth, and meeting URL validation (**69 tests**).

### Frontend (ESLint, TypeScript, Build, Playwright E2E + Axe WCAG 2.2 AA)

```bash
cd frontend
npm run lint
npx tsc --noEmit
npm run build
npx playwright test
```

Playwright exercises room joining, live caption/translation sync, grounded Q&A receipts, scoped host WebSocket tickets, synthetic mic capture, multi-format audio upload transcription, study packs/flashcards, 7-day auth/dashboard flows, responsive overflow checks (`360px`–`1920px`), and automated WCAG 2.2 AA accessibility scans.

---

## Deployment (Vultr)

Pushing to `main` triggers [`.github/workflows/deploy-vultr.yml`](./.github/workflows/deploy-vultr.yml), which:
1. Runs the full backend xUnit test suite (`dotnet test`).
2. Publishes `Levvy.Api` (`.NET 10 Release`) and builds the Next.js standalone bundle.
3. Uploads artifacts to **Vultr Compute** (`/opt/levvy` and `/opt/levvy-web`) and restarts the production services serving `levvy.tech`.

See [`docs/runbook.md`](./docs/runbook.md) for `/opt/levvy/.env` setup and production troubleshooting.

---

## Documentation

| Document | Contents |
|---|---|
| [`docs/README.md`](./docs/README.md) | Full documentation index |
| [`docs/diagrams/architecture.md`](./docs/diagrams/architecture.md) | Mermaid system architecture, live audio hot pipe, grounding, and CI/CD diagrams |
| [`docs/adr/`](./docs/adr/) | Architecture Decision Records (`0001`–`0005`) |
| [`docs/api.md`](./docs/api.md) | Complete REST (`/auth`, `/users`, `/sessions`) & WebSocket (`/ws/{sessionId}`) contract |
| [`docs/data-model.md`](./docs/data-model.md) | Entity-Relationship Diagram (ERD) and domain entity reference |
| [`docs/user-flows.md`](./docs/user-flows.md) | Host studio, student live workspace, TTS, grounded Q&A, and study pack flows |
| [`docs/runbook.md`](./docs/runbook.md) | Vultr Compute / Object Storage / PostgreSQL ops & troubleshooting guide |
| [`docs/security.md`](./docs/security.md) | Security & reliability audit findings (`C1`–`C3`, `H1`–`H7`, `M1`–`M7`) and fixes |
| [`docs/testing.md`](./docs/testing.md) | Testing strategy and verification coverage |
| [`docs/demo-script.md`](./docs/demo-script.md) | 5-minute live demo run sheet |
| [`docs/slides/pitch-deck.md`](./docs/slides/pitch-deck.md) | Pitch deck slides |
