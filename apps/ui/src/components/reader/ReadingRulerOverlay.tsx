import { useEffect, useState } from "react";
import { collectVisibleVisualLines, type VisualLineBand } from "../../lib/readingAids";

interface ReadingRulerOverlayProps {
  active: boolean;
  mode: "stepped" | "pointer";
  opacity: number;
  stageRef: React.RefObject<HTMLDivElement | null>;
  proseRef: React.RefObject<HTMLElement | null>;
  layoutKey: string;
}

export function ReadingRulerOverlay({
  active,
  mode,
  opacity,
  stageRef,
  proseRef,
  layoutKey,
}: ReadingRulerOverlayProps) {
  const [lines, setLines] = useState<VisualLineBand[]>([]);
  const [lineIndex, setLineIndex] = useState(0);
  const [pointerY, setPointerY] = useState<number>(200);
  const bandHeight = 36;

  // Measure visible visual lines whenever layout/page changes
  useEffect(() => {
    if (!active || mode !== "stepped") return;
    const measure = () => {
      const stage = stageRef.current;
      const prose = proseRef.current;
      if (!stage || !prose) return;
      const collected = collectVisibleVisualLines(prose, stage);
      setLines(collected);
      setLineIndex((prev) =>
        collected.length > 0 ? Math.min(prev, collected.length - 1) : 0,
      );
    };
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [active, mode, layoutKey, stageRef, proseRef]);

  // Keyboard stepping (ArrowUp / ArrowDown) in stepped mode
  useEffect(() => {
    if (!active || mode !== "stepped") return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setLineIndex((idx) => Math.min(Math.max(lines.length - 1, 0), idx + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setLineIndex((idx) => Math.max(0, idx - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, mode, lines.length]);

  // Smooth pointer follow in pointer mode (and hover snap in stepped mode)
  useEffect(() => {
    if (!active) return;
    const stage = stageRef.current;
    if (!stage) return;

    const onMove = (e: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      const relY = e.clientY - rect.top;
      if (mode === "pointer") {
        setPointerY(relY);
      } else if (lines.length > 0) {
        let bestIdx = 0;
        let bestDist = Number.POSITIVE_INFINITY;
        for (let i = 0; i < lines.length; i++) {
          const mid = (lines[i].top + lines[i].bottom) / 2;
          const dist = Math.abs(relY - mid);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        setLineIndex(bestIdx);
      }
    };

    stage.addEventListener("pointermove", onMove, { passive: true });
    return () => stage.removeEventListener("pointermove", onMove);
  }, [active, mode, lines, stageRef]);

  if (!active) return null;

  const currentLine = mode === "stepped" ? lines[lineIndex] : null;
  const slitTop = currentLine
    ? Math.max(0, currentLine.top - 4)
    : Math.max(0, pointerY - bandHeight / 2);
  const slitHeight = currentLine
    ? Math.max(22, currentLine.height + 8)
    : bandHeight;

  const maskColor = `rgba(10, 12, 16, ${Math.max(0.1, Math.min(0.85, opacity))})`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      {/* Top dimming veil */}
      <div
        className="absolute right-0 left-0 top-0 transition-[height] duration-75"
        style={{
          height: `${slitTop}px`,
          backgroundColor: maskColor,
        }}
      />
      {/* Illuminated reading slit hairline */}
      <div
        className="absolute right-0 left-0 border-y transition-[top,height] duration-75"
        style={{
          top: `${slitTop}px`,
          height: `${slitHeight}px`,
          borderColor: "rgba(116, 173, 232, 0.35)",
        }}
      />
      {/* Bottom dimming veil */}
      <div
        className="absolute right-0 bottom-0 left-0 transition-[top] duration-75"
        style={{
          top: `${slitTop + slitHeight}px`,
          backgroundColor: maskColor,
        }}
      />
    </div>
  );
}
