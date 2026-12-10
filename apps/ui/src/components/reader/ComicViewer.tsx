import { useState } from "react";
import { Columns2, FileText, ScrollText, ZoomIn, ZoomOut } from "lucide-react";
import { buildHareadUrl } from "../../lib/tauri";

interface ComicViewerProps {
  bookId: string;
  protocolOrigin: string;
  totalPages: number;
  currentPage: number;
  onChangePage: (page: number) => void;
}

type ComicLayout = "single" | "double" | "webtoon";

export function ComicViewer({
  bookId,
  protocolOrigin,
  totalPages,
  currentPage,
  onChangePage,
}: ComicViewerProps) {
  const [layout, setLayout] = useState<ComicLayout>("single");
  const [zoomPct, setZoomPct] = useState<number>(100);

  const pageUrl = (idx: number) =>
    buildHareadUrl(protocolOrigin, `book/${bookId}/page/${idx}`);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="flex h-9 shrink-0 items-center justify-between border-b px-4 text-xs"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex items-center gap-1">
          {(
            [
              { id: "single", label: "Single", icon: <FileText className="h-3.5 w-3.5" /> },
              { id: "double", label: "Spread", icon: <Columns2 className="h-3.5 w-3.5" /> },
              { id: "webtoon", label: "Webtoon", icon: <ScrollText className="h-3.5 w-3.5" /> },
            ] as { id: ComicLayout; label: string; icon: React.ReactNode }[]
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setLayout(mode.id)}
              className="flex items-center gap-1 rounded px-2 py-1 text-[11px]"
              style={{
                backgroundColor:
                  layout === mode.id ? "var(--hr-selected)" : "transparent",
                color:
                  layout === mode.id
                    ? "var(--hr-accent)"
                    : "var(--hr-text-muted)",
              }}
            >
              {mode.icon}
              <span>{mode.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoomPct((z) => Math.max(40, z - 15))}
            className="rounded border p-1"
            style={{ borderColor: "var(--hr-border)" }}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono-hr w-11 text-center text-[11px]">
            {zoomPct}%
          </span>
          <button
            type="button"
            onClick={() => setZoomPct((z) => Math.min(220, z + 15))}
            className="rounded border p-1"
            style={{ borderColor: "var(--hr-border)" }}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4">
        {layout === "webtoon" ? (
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-2">
            {Array.from({ length: totalPages }, (_, idx) => (
              <img
                key={idx}
                src={pageUrl(idx)}
                alt={`Page ${idx + 1}`}
                loading="lazy"
                onClick={() => onChangePage(idx)}
                style={{ width: `${zoomPct}%`, maxWidth: "100%" }}
                className="rounded border shadow-sm"
              />
            ))}
          </div>
        ) : layout === "double" ? (
          <div className="flex min-h-full items-center justify-center gap-2">
            <img
              src={pageUrl(currentPage)}
              alt={`Page ${currentPage + 1}`}
              style={{
                maxHeight: `${Math.round(zoomPct * 0.84)}vh`,
                maxWidth: "48%",
              }}
              className="rounded border object-contain"
            />
            {currentPage + 1 < totalPages && (
              <img
                src={pageUrl(currentPage + 1)}
                alt={`Page ${currentPage + 2}`}
                style={{
                  maxHeight: `${Math.round(zoomPct * 0.84)}vh`,
                  maxWidth: "48%",
                }}
                className="rounded border object-contain"
              />
            )}
          </div>
        ) : (
          <div className="flex min-h-full items-center justify-center">
            <img
              src={pageUrl(currentPage)}
              alt={`Page ${currentPage + 1}`}
              style={{
                maxHeight: `${Math.round(zoomPct * 0.84)}vh`,
                maxWidth: `${zoomPct}%`,
              }}
              className="rounded border object-contain shadow"
            />
          </div>
        )}
      </div>
    </div>
  );
}
