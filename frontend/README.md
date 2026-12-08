# Levvy Frontend

A responsive Next.js 16 accessibility workspace for live lecture transcription, real-time multilingual translation, speech playback, grounded Q&A, and study packs.

## Run Locally

1. Install Node.js 22 or newer and run `npm ci` in this directory.
2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL`. These public addresses are compiled into the client at build time — never place server API keys, `JWT_SECRET`, or `WS_HOST_KEY` here.
3. Run the .NET 10 backend API and PostgreSQL as documented in the root [`README.md`](../README.md).
4. Run `npm run dev` and open `http://localhost:3000`.

Students can join any lecture by room code without an account. Hosts sign in before creating a room, and signed-in users persist sessions for 7 days when **"Keep me signed in"** is checked.

## Production

```sh
npm run build
npm start
```

The `postbuild` script (`scripts/prepare-standalone.mjs`) copies `public/` and `.next/static/` into `.next/standalone/` so `npm start` runs the self-contained Next.js server cleanly. Set `PORT` and `HOSTNAME` as needed.

Google Sign-In is enabled automatically when both `NEXT_PUBLIC_GOOGLE_CLIENT_ID` and the backend `GOOGLE_CLIENT_ID` are configured.

## Routes

| Route | Purpose |
|---|---|
| `/` | Landing page, language pair preferences, room-code join, online meeting bot entry, and host CTA |
| `/login`, `/signup` | Email/password authentication, 7-day "Keep me signed in" toggle, and optional Google Sign-In |
| `/dashboard` | Role-aware workspace separating **Hosted by you** from **Joined lectures**, search/filters, study packs, profile settings, and sign-out |
| `/host` | Authenticated broadcast console: room code & QR code, live student/segment stats, Microphone / Browser Tab / Upload audio sources, pause/resume, live transcript mirror, and clean lecture wrap-up |
| `/session/[code]` | Student live workspace: synchronized original & translated caption cards, full-screen mode, speaker TTS playback, topic chapters, Ask Levvy grounded Q&A, and `[mm:ss]` audio receipt player |
| `/session/[code]/pack` | Post-class study pack: on-demand generation button, cited summary, topic chapters, keyboard-accessible flip flashcards, and full timestamped transcript |

## Audio Capture & Real-Time Capabilities

- **Cross-Device Microphone Capture:** Negotiates `audio/webm;codecs=opus`, `audio/webm`, `audio/mp4;codecs=mp4a.40.2`, `audio/mp4`, or `audio/ogg;codecs=opus` so desktop Chromium/Firefox, Android, and iOS/macOS Safari all record cleanly. Each 5-second ASR chunk is an independently decodable frame paired with a continuous recording for playback; pause/resume and real Web Audio metering are supported.
- **Browser Tab Capture:** Uses `getDisplayMedia` on desktop browsers (with upfront device capability detection so mobile users see clear guidance to use Microphone or Upload instead).
- **Upload & Transcribe:** Accepts `WebM`, `MP3`, `WAV`, `M4A`, `MP4`, `OGG`, and `FLAC` files via `POST /sessions/{id}/audio/transcribe`, storing playback audio and streaming transcribed segments straight into the lecture transcript.
- **Live Captions, Translation Backfill & TTS:** Captions and translations synchronize by `offsetMs`. Switching target languages sends `set_lang` over the active WebSocket and automatically backfills missing historical translations via `POST /sessions/{code}/translate`. Clicking the speaker icon on either caption card synthesizes natural speech via Deepgram Aura-2 (`POST /sessions/{code}/speak`).
- **Scoped Host WebSockets:** Signed-in hosts fetch a 30-second single-use ticket (`POST /sessions/{id}/ws-ticket`) before connecting to `/ws/{sessionId}`; user JWTs are never placed in WebSocket URLs.

## Verification

```sh
npm ci
npm run lint
npx tsc --noEmit
npm run build
npm test
```

Playwright uses installed Chrome on Windows and bundled Chromium elsewhere (`npx playwright install --with-deps chromium`). To run against the production standalone build on an isolated port:

```sh
PLAYWRIGHT_USE_PRODUCTION=true PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm test
```

Browser tests cover room joining, live caption/translation sync, grounded vs. ungrounded Q&A, audio receipt seeking, scoped host WebSocket tickets, synthetic mic capture, multi-format upload transcription, host page reset, study pack flashcards, 7-day auth/dashboard filtering, responsive overflow (`360px`–`1920px`), and automated `@axe-core/playwright` WCAG 2.2 AA scans.
