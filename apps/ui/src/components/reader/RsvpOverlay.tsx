import { useEffect, useMemo, useRef, useState } from "react";
import {
  FastForward,
  Pause,
  Play,
  Rewind,
  RotateCcw,
  X,
} from "lucide-react";
import type { RsvpToken } from "../../lib/readingAids";

interface RsvpOverlayProps {
  tokens: RsvpToken[];
  initialWpm: number;
  onChangeWpm: (wpm: number) => void;
  onClose: (finalBlockIndex: number | null) => void;
}

export function RsvpOverlay({
  tokens,
  initialWpm,
  onChangeWpm,
  onClose,
}: RsvpOverlayProps) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [wpm, setWpm] = useState(Math.max(100, Math.min(1200, initialWpm || 320)));
  const timerRef = useRef<number | null>(null);

  const current = tokens[index] ?? null;

  useEffect(() => {
    setIndex(0);
    setPlaying(false);
  }, [tokens]);

  useEffect(() => {
    if (!playing || !current) return;
    const baseMs = 60_000 / Math.max(100, wpm);
    const delayMs = Math.max(40, Math.round(baseMs * current.delayMultiplier));

    timerRef.current = window.setTimeout(() => {
      setIndex((prev) => {
        if (prev >= tokens.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, delayMs);

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [playing, index, wpm, current, tokens.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose(current?.blockIndex ?? null);
      } else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setIndex((i) => Math.min(Math.max(tokens.length - 1, 0), i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const next = Math.min(1200, wpm + 20);
        setWpm(next);
        onChangeWpm(next);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const next = Math.max(100, wpm - 20);
        setWpm(next);
        onChangeWpm(next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current?.blockIndex, onChangeWpm, onClose, tokens.length, wpm]);

  const jumpPrevSentence = () => {
    for (let i = index - 1; i >= 0; i--) {
      if (tokens[i].isSentenceStart) {
        setIndex(i);
        return;
      }
    }
    setIndex(0);
  };

  const jumpNextSentence = () => {
    for (let i = index + 1; i < tokens.length; i++) {
      if (tokens[i].isSentenceStart) {
        setIndex(i);
        return;
      }
    }
    setIndex(Math.max(0, tokens.length - 1));
  };

  const wordParts = useMemo(() => {
    if (!current) return { left: "", focal: "", right: "" };
    const chars = Array.from(current.word);
    const orp = Math.min(current.orpIndex, Math.max(0, chars.length - 1));
    return {
      left: chars.slice(0, orp).join(""),
      focal: chars[orp] ?? "",
      right: chars.slice(orp + 1).join(""),
    };
  }, [current]);

  const remainingMin = useMemo(() => {
    const remWords = Math.max(0, tokens.length - index);
    return remWords / Math.max(100, wpm);
  }, [tokens.length, index, wpm]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 backdrop-blur-md"
      style={{ backgroundColor: "rgba(14, 16, 22, 0.90)" }}
    >
      <div
        className="w-full max-w-2xl rounded-lg border p-6 shadow-2xl"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold">Mode Baca Cepat RSVP</span>
            <span
              className="font-mono-hr rounded px-1.5 py-0.5 text-[10px]"
              style={{
                backgroundColor: "var(--hr-selected)",
                color: "var(--hr-accent)",
              }}
            >
              {wpm} WPM
            </span>
          </div>
          <button
            type="button"
            onClick={() => onClose(current?.blockIndex ?? null)}
            className="flex items-center gap-1 rounded border px-2 py-1 text-[11px]"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-text-muted)",
            }}
          >
            <X className="h-3.5 w-3.5" />
            <span>Tutup & Sinkronkan</span>
          </button>
        </div>

        {/* ORP Focal Reticle Display */}
        <div
          className="relative my-6 flex h-36 items-center justify-center rounded-md border"
          style={{
            backgroundColor: "var(--hr-bg)",
            borderColor: "var(--hr-border)",
          }}
        >
          {/* Top & bottom focal notch */}
          <div
            className="absolute top-2 left-1/2 h-3 w-0.5 -translate-x-1/2"
            style={{ backgroundColor: "var(--hr-red)" }}
          />
          <div
            className="absolute bottom-2 left-1/2 h-3 w-0.5 -translate-x-1/2"
            style={{ backgroundColor: "var(--hr-red)" }}
          />

          {tokens.length === 0 ? (
            <span className="text-sm" style={{ color: "var(--hr-text-muted)" }}>
              Tidak ada teks pada bab ini.
            </span>
          ) : (
            <div className="flex w-full items-baseline font-serif text-4xl tracking-wide select-none">
              <span
                className="flex-1 text-right"
                style={{ color: "var(--hr-text)" }}
              >
                {wordParts.left}
              </span>
              <span
                className="font-bold"
                style={{ color: "var(--hr-red)" }}
              >
                {wordParts.focal}
              </span>
              <span
                className="flex-1 text-left"
                style={{ color: "var(--hr-text)" }}
              >
                {wordParts.right}
              </span>
            </div>
          )}
        </div>

        {/* Scrubber */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={Math.max(0, tokens.length - 1)}
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
            className="w-full accent-[var(--hr-accent)]"
          />
          <div
            className="font-mono-hr flex items-center justify-between text-[11px]"
            style={{ color: "var(--hr-text-muted)" }}
          >
            <span>
              Kata {Math.min(index + 1, tokens.length)} / {tokens.length}
            </span>
            <span>
              {remainingMin < 1
                ? "< 1 mnt tersisa"
                : `~${remainingMin.toFixed(1)} mnt tersisa di bab ini`}
            </span>
          </div>
        </div>

        {/* Transport & Speed Controls */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIndex(0)}
              title="Ulang Bab"
              className="rounded border p-2"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={jumpPrevSentence}
              title="Kalimat Sebelumnya"
              className="rounded border p-2"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
            >
              <Rewind className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="flex items-center gap-1.5 rounded border px-4 py-2 text-xs font-semibold"
              style={{
                backgroundColor: "var(--hr-selected)",
                borderColor: "var(--hr-accent)",
                color: "var(--hr-accent)",
              }}
            >
              {playing ? (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Jeda</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>Mulai</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={jumpNextSentence}
              title="Kalimat Berikutnya"
              className="rounded border p-2"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
            >
              <FastForward className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span style={{ color: "var(--hr-text-muted)" }}>Kecepatan:</span>
            <input
              type="range"
              min={100}
              max={1200}
              step={20}
              value={wpm}
              onChange={(e) => {
                const v = Number(e.target.value);
                setWpm(v);
                onChangeWpm(v);
              }}
              className="w-36 accent-[var(--hr-accent)]"
            />
            <span className="font-mono-hr w-16 text-right">{wpm} wpm</span>
          </div>
        </div>
      </div>
    </div>
  );
}
