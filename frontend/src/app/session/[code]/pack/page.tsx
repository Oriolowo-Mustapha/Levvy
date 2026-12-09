"use client";
import { use, useEffect, useRef, useState } from "react";
import { formatMmSs, type FlashcardDto, type StudyPackResponse } from "../../../../lib/api";
import { errorText, request, roomPath } from "../../../../lib/client";
import {
  AppHeader,
  AudioReceiptChip,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  PillDot,
  PrimaryActionButton,
} from "../../../../components/ui";

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}
import {
  AudioPlaybackControl,
  TranscriptFeed,
} from "../../../../components/lecture";

function Flashcard({
  card,
  onPlay,
}: {
  card: FlashcardDto;
  onPlay: (ms: number) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  return (
    <article className="flashcard">
      <button
        className={`flashcard-face ${flipped ? "flipped" : ""}`}
        aria-pressed={flipped}
        onClick={() => setFlipped(!flipped)}
      >
        <span>{flipped ? card.back : card.front}</span>
        <small>↻ {flipped ? "Back to question" : "Reveal answer"}</small>
      </button>
      <AudioReceiptChip offsetMs={card.sourceOffsetMs} onPlay={onPlay} />
    </article>
  );
}
export default function StudyPackPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [pack, setPack] = useState<StudyPackResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState<number | null>(null);
  const play = useRef<(ms: number) => void>(() => {});
  async function load(signal?: AbortSignal) {
    setLoading(true);
    setError("");
    try {
      setPack(
        await request<StudyPackResponse>(`${roomPath(code)}/pack`, { signal }),
      );
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }
  async function generateNow() {
    setGenerating(true);
    setError("");
    try {
      const generated = await request<StudyPackResponse>(
        `${roomPath(code)}/pack/generate`,
        { method: "POST" },
      );
      setPack(generated);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setGenerating(false);
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    request<StudyPackResponse>(`${roomPath(code)}/pack`, {
      signal: controller.signal,
    })
      .then(setPack)
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorText(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [code]);
  const onPlay = (ms: number) => play.current(ms);
  const offsets = new Set(pack?.transcript.map((line) => line.offsetMs));
  function summary() {
    return pack?.summary.split(/(\[\d+:\d{2}\])/).map((part, i) => {
      const match = part.match(/^\[(\d+):(\d{2})\]$/);
      const ms = match ? (Number(match[1]) * 60 + Number(match[2])) * 1000 : -1;
      return match && offsets.has(ms) ? (
        <AudioReceiptChip key={i} offsetMs={ms} onPlay={onPlay} />
      ) : (
        <span key={i}>{part}</span>
      );
    });
  }
  function exportMarkdown() {
    if (!pack) return;
    const cardsMd = pack.flashcards
      .map(
        (c, i) =>
          `### ${i + 1}. ${c.front}\n- **Answer:** ${c.back}\n- **Timestamp:** [${formatMmSs(c.sourceOffsetMs)}]`,
      )
      .join("\n\n");
    const transcriptMd = pack.transcript
      .map((l) => `- **[${formatMmSs(l.offsetMs)}]** ${l.text}`)
      .join("\n");
    const md = `# ${pack.title}\nRoom: ${pack.code}\n\n## Summary\n\n${pack.summary}\n\n## Flashcards\n\n${cardsMd}\n\n## Transcript\n\n${transcriptMd}\n`;
    downloadTextFile(`${pack.code}-study-pack.md`, md, "text/markdown;charset=utf-8");
  }
  function exportAnkiCsv() {
    if (!pack) return;
    const rows = [
      "Front,Back,Timestamp",
      ...pack.flashcards.map((c) =>
        [csvCell(c.front), csvCell(c.back), csvCell(formatMmSs(c.sourceOffsetMs))].join(","),
      ),
    ].join("\n");
    downloadTextFile(`${pack.code}-flashcards-anki.csv`, rows, "text/csv;charset=utf-8");
  }
  return (
    <>
      <AppHeader
        back={{ href: `/session/${code}`, label: "Back to lecture" }}
      />
      <main id="main" className="pack-main">
        <div className="page-heading">
          <div>
            <h1>{pack?.title || "Your lecture, made memorable."}</h1>
            <p>Revisit the ideas. Hear the source. Make them yours.</p>
          </div>
        </div>
        {pack && (
          <div className="export-bar" aria-label="Export study pack">
            <button
              type="button"
              className="button secondary small"
              onClick={exportMarkdown}
            >
              <Icon name="download" size={14} />
              Export Markdown
            </button>
            <button
              type="button"
              className="button secondary small"
              disabled={!pack.flashcards.length}
              onClick={exportAnkiCsv}
            >
              <Icon name="copy" size={14} />
              Export Anki CSV
            </button>
            <button
              type="button"
              className="button secondary small"
              onClick={() => window.print()}
            >
              Print / Save PDF
            </button>
          </div>
        )}
        {loading && (
          <LoadingState>Gathering your study materials…</LoadingState>
        )}
        {error && (
          <>
            <ErrorState message={error} retry={() => void load()} />
            <div className="pill-switch" style={{ marginTop: 12 }}>
              <PrimaryActionButton
                disabled={generating}
                onClick={() => void generateNow()}
              >
                {generating
                  ? "Generating study pack…"
                  : "Generate study pack & flashcards"}
                <PillDot />
              </PrimaryActionButton>
            </div>
          </>
        )}
        {pack && (
          <>
            <AudioPlaybackControl
              code={code}
              onReady={(fn) => {
                play.current = fn;
              }}
              onActive={setActive}
            />
            <section className="summary-panel panel">
              <h2>Your lecture in focus.</h2>
              {pack.summary ? (
                <div className="summary-text">{summary()}</div>
              ) : (
                <EmptyState title="Still putting the pieces together">
                  Your summary is not ready. Refresh after study-pack generation
                  completes.
                </EmptyState>
              )}
            </section>
            <section className="study-section">
              <div className="section-heading">
                <h2>A little practice. A lasting memory.</h2>
                <span>{pack.flashcards.length} flashcards</span>
              </div>
              <div className="flashcard-grid">
                {pack.flashcards
                  .filter((card) => offsets.has(card.sourceOffsetMs))
                  .map((card) => (
                    <Flashcard key={card.id} card={card} onPlay={onPlay} />
                  ))}
              </div>
              {!pack.flashcards.length && (
                <EmptyState title="No flashcards yet">
                  <p>
                    Generate your summary and flashcards directly from the
                    lecture transcript.
                  </p>
                  <div className="pill-switch" style={{ marginTop: 12 }}>
                    <PrimaryActionButton
                      disabled={generating}
                      onClick={() => void generateNow()}
                    >
                      {generating
                        ? "Generating…"
                        : "Generate study pack & flashcards"}
                      <PillDot />
                    </PrimaryActionButton>
                  </div>
                </EmptyState>
              )}
            </section>
            <TranscriptFeed
              lines={pack.transcript}
              onPlay={onPlay}
              active={active}
              parts={pack.parts}
            />
          </>
        )}
      </main>
    </>
  );
}
