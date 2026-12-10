import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Columns2,
  FileText,
  Maximize2,
  MoveHorizontal,
  ScrollText,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { type TocNode, buildHareadUrl, saveBookCover } from "../../lib/tauri";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type PdfLayoutMode = "single" | "double" | "scroll";
type PdfZoomMode = "fit-width" | "fit-page" | "custom";

interface PdfCanvasViewerProps {
  bookId: string;
  protocolOrigin: string;
  currentPage: number; // 0-based index
  hasCover: boolean;
  onTotalPagesLoaded?: (total: number) => void;
  onOutlineLoaded?: (nodes: TocNode[]) => void;
  onChangePage?: (page: number) => void;
  onCoverSaved?: (coverHash: string) => void;
}

interface RawOutlineItem {
  title: string;
  dest: string | unknown[] | null;
  items?: RawOutlineItem[];
}

function computePdfSpreadPages(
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

async function resolveOutlineDestToPageIndex(
  doc: pdfjsLib.PDFDocumentProxy,
  dest: string | unknown[] | null,
): Promise<number | null> {
  if (!dest) return null;
  try {
    let destArray: unknown[] | null = null;
    if (typeof dest === "string") {
      destArray = await doc.getDestination(dest);
    } else if (Array.isArray(dest)) {
      destArray = dest;
    }
    if (!destArray || destArray.length === 0) return null;
    const ref = destArray[0];
    if (typeof ref === "number" && Number.isFinite(ref)) {
      return Math.max(0, Math.min(Math.floor(ref), doc.numPages - 1));
    }
    if (ref && typeof ref === "object") {
      const idx = await doc.getPageIndex(
        ref as Parameters<pdfjsLib.PDFDocumentProxy["getPageIndex"]>[0],
      );
      if (idx >= 0 && idx < doc.numPages) return idx;
    }
  } catch {
    return null;
  }
  return null;
}

async function convertPdfOutline(
  doc: pdfjsLib.PDFDocumentProxy,
  items: RawOutlineItem[],
  prefix = "pdf-toc",
): Promise<TocNode[]> {
  const result: TocNode[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const id = `${prefix}-${i}`;
    const pageIdx = await resolveOutlineDestToPageIndex(doc, item.dest);
    const children =
      item.items && item.items.length > 0
        ? await convertPdfOutline(doc, item.items, id)
        : [];
    result.push({
      id,
      label: item.title?.trim() || `Halaman ${(pageIdx ?? 0) + 1}`,
      href: pageIdx !== null ? `page:${pageIdx + 1}` : "",
      section_index: pageIdx,
      children,
    });
  }
  return result;
}

interface PdfPageSurfaceProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number; // 1-based
  scale: number;
  baseWidth: number;
  baseHeight: number;
  lazy?: boolean;
  onRenderState?: (rendering: boolean) => void;
}

function PdfPageSurface({
  pdfDoc,
  pageNumber,
  scale,
  baseWidth,
  baseHeight,
  lazy = false,
  onRenderState,
}: PdfPageSurfaceProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const [shouldRender, setShouldRender] = useState(!lazy);
  const [renderedSize, setRenderedSize] = useState<{
    width: number;
    height: number;
  }>({
    width: Math.max(120, Math.floor(baseWidth * scale)),
    height: Math.max(160, Math.floor(baseHeight * scale)),
  });

  useEffect(() => {
    setRenderedSize({
      width: Math.max(120, Math.floor(baseWidth * scale)),
      height: Math.max(160, Math.floor(baseHeight * scale)),
    });
  }, [baseWidth, baseHeight, scale]);

  useEffect(() => {
    if (!lazy) {
      setShouldRender(true);
      return;
    }
    const el = wrapperRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setShouldRender(true);
            return;
          }
        }
      },
      { rootMargin: "650px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [lazy]);

  useEffect(() => {
    if (!shouldRender) return;
    let cancelled = false;
    let activeRender: pdfjsLib.RenderTask | null = null;
    let activeTextLayer: pdfjsLib.TextLayer | null = null;

    onRenderState?.(true);

    pdfDoc
      .getPage(pageNumber)
      .then(async (page) => {
        if (cancelled || !canvasRef.current) return;
        const dpr = window.devicePixelRatio || 1;
        const viewport = page.getViewport({ scale });
        const widthPx = Math.floor(viewport.width);
        const heightPx = Math.floor(viewport.height);

        setRenderedSize({ width: widthPx, height: heightPx });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${widthPx}px`;
        canvas.style.height = `${heightPx}px`;

        activeRender = page.render({
          canvasContext: ctx,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
          canvas,
        });
        await activeRender.promise;
        if (cancelled) return;

        // Render native selectable TextLayer aligned to the exact viewport scale
        const textContainer = textLayerRef.current;
        if (textContainer) {
          textContainer.replaceChildren();
          textContainer.style.setProperty(
            "--scale-factor",
            String(viewport.scale),
          );
          textContainer.style.setProperty(
            "--total-scale-factor",
            String(viewport.scale),
          );
          textContainer.style.width = `${widthPx}px`;
          textContainer.style.height = `${heightPx}px`;

          activeTextLayer = new pdfjsLib.TextLayer({
            textContentSource: page.streamTextContent(),
            container: textContainer,
            viewport,
          });
          await activeTextLayer.render();
        }
      })
      .catch((err: unknown) => {
        if (
          !cancelled &&
          !String(err).includes("RenderingCancelled") &&
          !String(err).includes("AbortException")
        ) {
          console.error(`PDF page ${pageNumber} render error:`, err);
        }
      })
      .finally(() => {
        if (!cancelled) onRenderState?.(false);
      });

    return () => {
      cancelled = true;
      activeRender?.cancel();
      activeTextLayer?.cancel();
    };
  }, [pdfDoc, pageNumber, scale, shouldRender, onRenderState]);

  return (
    <div
      ref={wrapperRef}
      data-pdf-page={pageNumber - 1}
      className="relative shrink-0 overflow-hidden rounded border bg-white shadow-lg"
      style={{
        width: `${renderedSize.width}px`,
        height: `${renderedSize.height}px`,
        borderColor: "var(--hr-border)",
      }}
    >
      {shouldRender ? (
        <>
          <canvas ref={canvasRef} className="block" />
          <div ref={textLayerRef} className="hr-pdf-text-layer" />
        </>
      ) : (
        <div
          className="flex h-full w-full items-center justify-center text-xs"
          style={{
            backgroundColor: "var(--hr-surface)",
            color: "var(--hr-text-faint)",
          }}
        >
          Halaman {pageNumber}
        </div>
      )}
    </div>
  );
}

export function PdfCanvasViewer({
  bookId,
  protocolOrigin,
  currentPage,
  hasCover,
  onTotalPagesLoaded,
  onOutlineLoaded,
  onChangePage,
  onCoverSaved,
}: PdfCanvasViewerProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const coverAttemptedRef = useRef<Set<string>>(new Set());
  const internalScrollPageRef = useRef<number | null>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [baseSize, setBaseSize] = useState<{ width: number; height: number }>({
    width: 612,
    height: 792,
  });
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(
    {
      width: 900,
      height: 720,
    },
  );
  const [layoutMode, setLayoutMode] = useState<PdfLayoutMode>("single");
  const [startFromEven, setStartFromEven] = useState<boolean>(true);
  const [zoomMode, setZoomMode] = useState<PdfZoomMode>("fit-width");
  const [customScale, setCustomScale] = useState<number>(1.35);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState<boolean>(false);

  // Measure PDF stage container for responsive Fit Width / Fit Page
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      setStageSize({
        width: Math.max(320, el.clientWidth - 48),
        height: Math.max(320, el.clientHeight - 48),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Load PDF document, extract native outline TOC, and generate cover thumbnail if missing
  useEffect(() => {
    let cancelled = false;
    setError(null);
    setPdfDoc(null);

    const url = buildHareadUrl(protocolOrigin, `book/${bookId}/raw`);
    const task = pdfjsLib.getDocument({ url });

    task.promise
      .then(async (doc) => {
        if (cancelled) {
          void task.destroy();
          return;
        }
        setPdfDoc(doc);
        onTotalPagesLoaded?.(doc.numPages);

        // Fetch page 1 intrinsic dimensions + auto-generate cover thumbnail when absent
        try {
          const page1 = await doc.getPage(1);
          if (cancelled) return;
          const vp1 = page1.getViewport({ scale: 1 });
          setBaseSize({ width: vp1.width, height: vp1.height });

          if (!hasCover && !coverAttemptedRef.current.has(bookId)) {
            coverAttemptedRef.current.add(bookId);
            const thumbScale = Math.min(0.55, 320 / Math.max(vp1.width, 1));
            const thumbVp = page1.getViewport({ scale: thumbScale });
            const offscreen = document.createElement("canvas");
            offscreen.width = Math.max(1, Math.floor(thumbVp.width));
            offscreen.height = Math.max(1, Math.floor(thumbVp.height));
            const ctx = offscreen.getContext("2d");
            if (ctx) {
              ctx.fillStyle = "#ffffff";
              ctx.fillRect(0, 0, offscreen.width, offscreen.height);
              await page1.render({
                canvasContext: ctx,
                viewport: thumbVp,
                canvas: offscreen,
              }).promise;
              if (!cancelled) {
                const dataUrl = offscreen.toDataURL("image/jpeg", 0.82);
                const hash = await saveBookCover(bookId, dataUrl);
                if (hash && !cancelled) {
                  onCoverSaved?.(hash);
                }
              }
            }
          }
        } catch {
          // Non-fatal: fallback dimensions already initialized
        }

        // Extract native PDF bookmark outline into TocNode[]
        try {
          const rawOutline = await doc.getOutline();
          if (!cancelled && rawOutline && rawOutline.length > 0) {
            const tocNodes = await convertPdfOutline(
              doc,
              rawOutline as unknown as RawOutlineItem[],
            );
            if (!cancelled && tocNodes.length > 0) {
              onOutlineLoaded?.(tocNodes);
            }
          }
        } catch {
          // Outline optional in PDFs
        }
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
  }, [
    bookId,
    protocolOrigin,
    hasCover,
    onTotalPagesLoaded,
    onOutlineLoaded,
    onCoverSaved,
  ]);

  const effectiveScale = useMemo(() => {
    const gapAllowance = layoutMode === "double" ? 16 : 0;
    const cols = layoutMode === "double" ? 2 : 1;
    if (zoomMode === "fit-width") {
      const availWidth = Math.max(240, (stageSize.width - gapAllowance) / cols);
      return Math.max(
        0.4,
        Math.min(2.6, Number((availWidth / baseSize.width).toFixed(3))),
      );
    }
    if (zoomMode === "fit-page") {
      const availWidth = Math.max(240, (stageSize.width - gapAllowance) / cols);
      const scaleW = availWidth / baseSize.width;
      const scaleH = stageSize.height / baseSize.height;
      return Math.max(
        0.4,
        Math.min(2.6, Number(Math.min(scaleW, scaleH).toFixed(3))),
      );
    }
    return customScale;
  }, [zoomMode, customScale, layoutMode, stageSize, baseSize]);

  const totalPages = pdfDoc?.numPages ?? 0;

  const spreadPages = useMemo(
    () => computePdfSpreadPages(currentPage, totalPages, startFromEven),
    [currentPage, totalPages, startFromEven],
  );

  // Double-spread keyboard navigation override
  useEffect(() => {
    if (layoutMode !== "double" || !onChangePage || totalPages <= 0) return;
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
        const cur = computePdfSpreadPages(
          currentPage,
          totalPages,
          startFromEven,
        );
        const next = (cur[cur.length - 1] ?? currentPage) + 1;
        if (next < totalPages) onChangePage(next);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        e.stopPropagation();
        const cur = computePdfSpreadPages(
          currentPage,
          totalPages,
          startFromEven,
        );
        const prev = (cur[0] ?? currentPage) - 1;
        if (prev >= 0) onChangePage(prev);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [currentPage, layoutMode, onChangePage, startFromEven, totalPages]);

  // Continuous Scroll: sync external page jumps (TOC / scrubber) to scroll position
  useEffect(() => {
    if (layoutMode !== "scroll" || !stageRef.current) return;
    if (internalScrollPageRef.current === currentPage) {
      internalScrollPageRef.current = null;
      return;
    }
    const target = stageRef.current.querySelector<HTMLElement>(
      `[data-pdf-page="${currentPage}"]`,
    );
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [currentPage, layoutMode, pdfDoc]);

  // Continuous Scroll: update currentPage as user scrolls down pages
  const handleContinuousScroll = useCallback(() => {
    if (layoutMode !== "scroll" || !stageRef.current || !onChangePage) return;
    const stage = stageRef.current;
    const stageRect = stage.getBoundingClientRect();
    const midY = stageRect.top + stageRect.height * 0.35;
    const nodes = stage.querySelectorAll<HTMLElement>("[data-pdf-page]");
    let closestPage = currentPage;
    let closestDist = Number.POSITIVE_INFINITY;
    nodes.forEach((node) => {
      const rect = node.getBoundingClientRect();
      const dist = Math.abs(rect.top - midY);
      if (rect.top <= midY && rect.bottom >= midY) {
        closestPage = Number(node.dataset.pdfPage ?? "0");
        closestDist = 0;
      } else if (dist < closestDist) {
        closestDist = dist;
        closestPage = Number(node.dataset.pdfPage ?? "0");
      }
    });
    if (closestPage !== currentPage) {
      internalScrollPageRef.current = closestPage;
      onChangePage(closestPage);
    }
  }, [currentPage, layoutMode, onChangePage]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="flex h-9 shrink-0 items-center justify-between gap-2 border-b px-3 text-xs"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex items-center gap-1">
          {(
            [
              {
                id: "single",
                label: "Single",
                icon: <FileText className="h-3.5 w-3.5" />,
              },
              {
                id: "double",
                label: "Spread",
                icon: <Columns2 className="h-3.5 w-3.5" />,
              },
              {
                id: "scroll",
                label: "Scroll",
                icon: <ScrollText className="h-3.5 w-3.5" />,
              },
            ] as { id: PdfLayoutMode; label: string; icon: React.ReactNode }[]
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setLayoutMode(mode.id)}
              className="flex items-center gap-1 rounded px-2 py-1 text-[11px]"
              style={{
                backgroundColor:
                  layoutMode === mode.id ? "var(--hr-selected)" : "transparent",
                color:
                  layoutMode === mode.id
                    ? "var(--hr-accent)"
                    : "var(--hr-text-muted)",
              }}
            >
              {mode.icon}
              <span>{mode.label}</span>
            </button>
          ))}

          {layoutMode === "double" && (
            <button
              type="button"
              onClick={() => setStartFromEven((v) => !v)}
              title="Mulai spread dari halaman genap (halaman 1 tampil sendiri)"
              className="ml-1 flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]"
              style={{
                backgroundColor: startFromEven
                  ? "var(--hr-selected)"
                  : "transparent",
                borderColor: startFromEven
                  ? "var(--hr-accent)"
                  : "var(--hr-border)",
                color: startFromEven
                  ? "var(--hr-accent)"
                  : "var(--hr-text-muted)",
              }}
            >
              <BookOpen className="h-3 w-3" />
              <span>Sampul Solo</span>
            </button>
          )}

          <span
            className="ml-2 hidden text-[11px] lg:inline"
            style={{ color: "var(--hr-text-faint)" }}
          >
            PDF Canvas + TextLayer {rendering ? "• Rendering..." : ""}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoomMode("fit-width")}
            className="flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]"
            style={{
              backgroundColor:
                zoomMode === "fit-width" ? "var(--hr-selected)" : "transparent",
              borderColor:
                zoomMode === "fit-width"
                  ? "var(--hr-accent)"
                  : "var(--hr-border)",
              color:
                zoomMode === "fit-width"
                  ? "var(--hr-accent)"
                  : "var(--hr-text-muted)",
            }}
          >
            <MoveHorizontal className="h-3 w-3" />
            <span>Fit Lebar</span>
          </button>

          <button
            type="button"
            onClick={() => setZoomMode("fit-page")}
            className="flex items-center gap-1 rounded border px-2 py-0.5 text-[11px]"
            style={{
              backgroundColor:
                zoomMode === "fit-page" ? "var(--hr-selected)" : "transparent",
              borderColor:
                zoomMode === "fit-page"
                  ? "var(--hr-accent)"
                  : "var(--hr-border)",
              color:
                zoomMode === "fit-page"
                  ? "var(--hr-accent)"
                  : "var(--hr-text-muted)",
            }}
          >
            <Maximize2 className="h-3 w-3" />
            <span>Fit Halaman</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setZoomMode("custom");
              setCustomScale(
                Math.max(0.5, Number((effectiveScale - 0.15).toFixed(2))),
              );
            }}
            className="rounded border p-1"
            style={{ borderColor: "var(--hr-border)" }}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono-hr w-12 text-center text-[11px]">
            {Math.round(effectiveScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => {
              setZoomMode("custom");
              setCustomScale(
                Math.min(3.0, Number((effectiveScale + 0.15).toFixed(2))),
              );
            }}
            className="rounded border p-1"
            style={{ borderColor: "var(--hr-border)" }}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        onScroll={layoutMode === "scroll" ? handleContinuousScroll : undefined}
        className="flex flex-1 flex-col items-center overflow-auto p-6"
      >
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
        ) : !pdfDoc ? (
          <div
            className="flex h-full items-center justify-center text-xs"
            style={{ color: "var(--hr-text-muted)" }}
          >
            Memuat dokumen PDF...
          </div>
        ) : layoutMode === "scroll" ? (
          <div className="flex flex-col items-center gap-4 pb-10">
            {Array.from({ length: totalPages }, (_, idx) => (
              <PdfPageSurface
                key={idx}
                pdfDoc={pdfDoc}
                pageNumber={idx + 1}
                scale={effectiveScale}
                baseWidth={baseSize.width}
                baseHeight={baseSize.height}
                lazy
              />
            ))}
          </div>
        ) : layoutMode === "double" ? (
          <div className="flex min-h-full items-start justify-center gap-4">
            {spreadPages.map((pageIdx) => (
              <PdfPageSurface
                key={pageIdx}
                pdfDoc={pdfDoc}
                pageNumber={pageIdx + 1}
                scale={effectiveScale}
                baseWidth={baseSize.width}
                baseHeight={baseSize.height}
                onRenderState={setRendering}
              />
            ))}
          </div>
        ) : (
          <PdfPageSurface
            pdfDoc={pdfDoc}
            pageNumber={Math.min(Math.max(currentPage + 1, 1), totalPages)}
            scale={effectiveScale}
            baseWidth={baseSize.width}
            baseHeight={baseSize.height}
            onRenderState={setRendering}
          />
        )}
      </div>
    </div>
  );
}
