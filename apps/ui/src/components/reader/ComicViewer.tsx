import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  Columns2,
  FileText,
  Maximize2,
  MoveHorizontal,
  ScrollText,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { buildHareadUrl } from "../../lib/tauri";

interface ComicViewerProps {
  bookId: string;
  protocolOrigin: string;
  totalPages: number;
  currentPage: number;
  onChangePage: (page: number) => void;
}

type ComicLayout = "single" | "double" | "webtoon";
type ComicFit = "height" | "width" | "custom";

function computeSpreadPages(
  currentPage: number,
  totalPages: number,
  startFromEven: boolean,
): number[] {
  if (totalPages <= 0) return [];
  const clamped = Math.max(0, Math.min(currentPage, totalPages - 1));
  if (startFromEven) {
    if (clamped === 0) return [0];
    const first = clamped % 2 === 1 ? clamped : clamped - 1;
    return first + 1 < totalPages ? [first, first + 1] : [first];
  }
  const first = clamped % 2 === 0 ? clamped : clamped - 1;
  return first + 1 < totalPages ? [first, first + 1] : [first];
}

export function ComicViewer({
  bookId,
  protocolOrigin,
  totalPages,
  currentPage,
  onChangePage,
}: ComicViewerProps) {
  const [layout, setLayout] = useState<ComicLayout>("single");
  const [fitMode, setFitMode] = useState<ComicFit>("height");
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [startFromEven, setStartFromEven] = useState<boolean>(true);
  const [mangaRtl, setMangaRtl] = useState<boolean>(false);

  const pageUrl = useCallback(
    (idx: number) =>
      buildHareadUrl(protocolOrigin, `book/${bookId}/page/${idx}`),
    [bookId, protocolOrigin],
  );

  const spreadPages = useMemo(
    () => computeSpreadPages(currentPage, totalPages, startFromEven),
    [currentPage, totalPages, startFromEven],
  );

  const stepPage = useCallback(
    (delta: 1 | -1) => {
      if (layout === "double") {
        const curSpread = computeSpreadPages(
          currentPage,
          totalPages,
          startFromEven,
        );
        if (curSpread.length === 0) return;
        if (delta > 0) {
          const next = curSpread[curSpread.length - 1] + 1;
          if (next < totalPages) onChangePage(next);
        } else {
          const prev = curSpread[0] - 1;
          if (prev >= 0) onChangePage(prev);
        }
      } else {
        const next = Math.max(0, Math.min(currentPage + delta, totalPages - 1));
        if (next !== currentPage) onChangePage(next);
      }
    },
    [currentPage, layout, onChangePage, startFromEven, totalPages],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        e.stopPropagation();
        stepPage(mangaRtl ? -1 : 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        e.stopPropagation();
        stepPage(mangaRtl ? 1 : -1);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [mangaRtl, stepPage]);

  const singleImgStyle: React.CSSProperties =
    fitMode === "width"
      ? { width: "100%", maxWidth: "1080px", height: "auto" }
      : fitMode === "height"
        ? { maxHeight: "calc(100vh - 168px)", maxWidth: "100%" }
        : {
            maxHeight: `${Math.round(zoomPct * 0.84)}vh`,
            maxWidth: `${zoomPct}%`,
          };

  const spreadImgStyle: React.CSSProperties =
    fitMode === "width"
      ? { width: "49%", height: "auto" }
      : fitMode === "height"
        ? { maxHeight: "calc(100vh - 168px)", maxWidth: "49%" }
        : {
            maxHeight: `${Math.round(zoomPct * 0.84)}vh`,
            maxWidth: "49%",
          };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="flex h-11 shrink-0 items-center justify-between gap-2 border-b px-4 text-xs"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border-subtle)",
        }}
      >
        <div className="flex items-center gap-2">
          <div className="hr-segment">
            {(
              [
                {
                  id: "single",
                  label: "Tunggal",
                  icon: <FileText className="h-3.5 w-3.5" />,
                },
                {
                  id: "double",
                  label: "Dua halaman",
                  icon: <Columns2 className="h-3.5 w-3.5" />,
                },
                {
                  id: "webtoon",
                  label: "Gulir",
                  icon: <ScrollText className="h-3.5 w-3.5" />,
                },
              ] as { id: ComicLayout; label: string; icon: React.ReactNode }[]
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setLayout(mode.id)}
                className="hr-segment-btn"
                data-active={layout === mode.id}
                style={{ height: 26 }}
              >
                {mode.icon}
                <span>{mode.label}</span>
              </button>
            ))}
          </div>

          {layout === "double" && (
            <button
              type="button"
              onClick={() => setStartFromEven((v) => !v)}
              title="Mulai dari halaman genap (sampul tampil sendiri)"
              className="hr-btn-ghost"
              data-active={startFromEven}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Sampul solo</span>
            </button>
          )}

          {layout !== "webtoon" && (
            <button
              type="button"
              onClick={() => setMangaRtl((v) => !v)}
              title="Arah baca kanan ke kiri (Manga)"
              className="hr-btn-ghost"
              data-active={mangaRtl}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>{mangaRtl ? "Kanan → Kiri" : "Kiri → Kanan"}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFitMode("height")}
            title="Sesuai tinggi layar"
            className="hr-btn-ghost"
            data-active={fitMode === "height"}
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Tinggi</span>
          </button>

          <button
            type="button"
            onClick={() => setFitMode("width")}
            title="Sesuai lebar layar"
            className="hr-btn-ghost"
            data-active={fitMode === "width"}
          >
            <MoveHorizontal className="h-3.5 w-3.5" />
            <span>Lebar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFitMode("custom");
              setZoomPct((z) => Math.max(40, z - 15));
            }}
            className="hr-icon-btn"
            style={{ width: 28, height: 28 }}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center text-xs tabular-nums">
            {fitMode === "custom"
              ? `${zoomPct}%`
              : fitMode === "width"
                ? "Lebar"
                : "Tinggi"}
          </span>
          <button
            type="button"
            onClick={() => {
              setFitMode("custom");
              setZoomPct((z) => Math.min(220, z + 15));
            }}
            className="hr-icon-btn"
            style={{ width: 28, height: 28 }}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-5">
        {layout === "webtoon" ? (
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-3">
            {Array.from({ length: totalPages }, (_, idx) => (
              <img
                key={idx}
                src={pageUrl(idx)}
                alt={`Page ${idx + 1}`}
                loading="lazy"
                onClick={() => onChangePage(idx)}
                style={{
                  width: fitMode === "custom" ? `${zoomPct}%` : "100%",
                  maxWidth: "100%",
                }}
                className="rounded-lg shadow-md"
              />
            ))}
          </div>
        ) : layout === "double" ? (
          <div
            className={`flex min-h-full items-center justify-center gap-3 ${
              mangaRtl ? "flex-row-reverse" : "flex-row"
            }`}
          >
            {spreadPages.map((pageIdx) => (
              <img
                key={pageIdx}
                src={pageUrl(pageIdx)}
                alt={`Page ${pageIdx + 1}`}
                onClick={() => {
                  const isFirst = pageIdx === spreadPages[0];
                  stepPage(isFirst ? -1 : 1);
                }}
                style={spreadImgStyle}
                className="cursor-pointer rounded-lg object-contain shadow-lg"
              />
            ))}
          </div>
        ) : (
          <div className="flex min-h-full items-center justify-center">
            <img
              src={pageUrl(currentPage)}
              alt={`Page ${currentPage + 1}`}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const clickedLeft = e.clientX - rect.left < rect.width / 2;
                stepPage(clickedLeft ? (mangaRtl ? 1 : -1) : mangaRtl ? -1 : 1);
              }}
              style={singleImgStyle}
              className="cursor-pointer rounded-lg object-contain shadow-lg"
            />
          </div>
        )}
      </div>
    </div>
  );
}
