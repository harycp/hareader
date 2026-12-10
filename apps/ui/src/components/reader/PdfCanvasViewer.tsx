import { useEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { buildHareadUrl } from "../../lib/tauri";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasViewerProps {
  bookId: string;
  protocolOrigin: string;
  currentPage: number; // 0-based index
  onTotalPagesLoaded?: (total: number) => void;
}

export function PdfCanvasViewer({
  bookId,
  protocolOrigin,
  currentPage,
  onTotalPagesLoaded,
}: PdfCanvasViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [scale, setScale] = useState<number>(1.35);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setPdfDoc(null);

    const url = buildHareadUrl(protocolOrigin, `book/${bookId}/raw`);
    const task = pdfjsLib.getDocument({ url });

    task.promise
      .then((doc) => {
        if (cancelled) {
          void task.destroy();
          return;
        }
        setPdfDoc(doc);
        onTotalPagesLoaded?.(doc.numPages);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(`Gagal merender PDF: ${String(err)}`);
        }
      });

    return () => {
      cancelled = true;
      void task.destroy();
    };
  }, [bookId, protocolOrigin, onTotalPagesLoaded]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let activeRender: pdfjsLib.RenderTask | null = null;

    const pageNum = Math.min(Math.max(currentPage + 1, 1), pdfDoc.numPages);
    setRendering(true);

    pdfDoc
      .getPage(pageNum)
      .then((page) => {
        if (cancelled || !canvasRef.current) return;
        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const renderContext = {
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        };
        // pdfjs-dist v6 accepts `canvas` alongside `canvasContext`
        activeRender = page.render({
          ...renderContext,
          canvas,
        });
        return activeRender.promise;
      })
      .then(() => {
        if (!cancelled) setRendering(false);
      })
      .catch((err: unknown) => {
        if (!cancelled && String(err).indexOf("RenderingCancelled") === -1) {
          setError(`Gagal merender halaman PDF: ${String(err)}`);
          setRendering(false);
        }
      });

    return () => {
      cancelled = true;
      activeRender?.cancel();
    };
  }, [pdfDoc, currentPage, scale]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="flex h-9 shrink-0 items-center justify-between border-b px-4 text-xs"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <span style={{ color: "var(--hr-text-muted)" }}>
          PDF Vector Canvas {rendering ? "• Rendering..." : ""}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))
            }
            className="rounded border p-1"
            style={{ borderColor: "var(--hr-border)" }}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono-hr w-12 text-center text-[11px]">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() =>
              setScale((s) => Math.min(3.0, +(s + 0.15).toFixed(2)))
            }
            className="rounded border p-1"
            style={{ borderColor: "var(--hr-border)" }}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 items-start justify-center overflow-auto p-6">
        {error ? (
          <div
            className="rounded border px-4 py-3 text-xs"
            style={{
              backgroundColor: "var(--hr-surface)",
              borderColor: "var(--hr-red)",
              color: "var(--hr-red)",
            }}
          >
            {error}
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className="rounded border bg-white shadow-lg"
            style={{ borderColor: "var(--hr-border)" }}
          />
        )}
      </div>
    </div>
  );
}
