import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ListTree,
  SlidersHorizontal,
} from "lucide-react";
import {
  type SectionPayload,
  getBookSection,
} from "../../lib/tauri";
import { type OpenBookTab, useHareadStore } from "../../store/useHareadStore";
import { ComicViewer } from "./ComicViewer";
import { PdfCanvasViewer } from "./PdfCanvasViewer";
import { TocTree } from "./TocTree";
import { TypographyInspector } from "./TypographyInspector";

interface ReaderWorkspaceProps {
  tab: OpenBookTab;
}

export function ReaderWorkspace({ tab }: ReaderWorkspaceProps) {
  const theme = useHareadStore((s) => s.theme);
  const typography = useHareadStore((s) => s.settings.typography);
  const protocolOrigin = useHareadStore(
    (s) => s.appInfo?.protocol_origin ?? "http://haread.localhost",
  );
  const setTheme = useHareadStore((s) => s.setTheme);
  const updateTypography = useHareadStore((s) => s.updateTypography);
  const setActiveTab = useHareadStore((s) => s.setActiveTab);
  const setTabSection = useHareadStore((s) => s.setTabSection);
  const persistProgress = useHareadStore((s) => s.persistProgress);

  const [tocOpen, setTocOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [tocFilter, setTocFilter] = useState("");
  const [sectionPayload, setSectionPayload] = useState<SectionPayload | null>(
    null,
  );
  const [loadingSection, setLoadingSection] = useState(false);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const { session, currentSection, bookId } = tab;
  const isPdf = session.book.format === "pdf";
  const isComic =
    session.book.format === "cbz" || session.book.format === "cbt";
  const isReflowable = !isPdf && !isComic;

  const totalUnits = Math.max(
    isPdf && pdfPageCount ? pdfPageCount : session.sections.length,
    1,
  );

  const goToSection = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(nextIndex, totalUnits - 1));
      setTabSection(bookId, clamped);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    },
    [bookId, setTabSection, totalUnits],
  );

  // Load reflowable section HTML from Rust via IPC
  useEffect(() => {
    if (!isReflowable) return;
    let cancelled = false;
    setLoadingSection(true);
    setSectionError(null);

    getBookSection(bookId, currentSection)
      .then((payload) => {
        if (!cancelled) {
          setSectionPayload(payload);
          setLoadingSection(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSectionError(`Gagal memuat bab: ${String(err)}`);
          setLoadingSection(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [bookId, currentSection, isReflowable]);

  // Debounced auto-save reading progress to SQLite
  useEffect(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    const secInfo = session.sections[currentSection];
    const pct =
      totalUnits <= 1
        ? 100
        : Number((((currentSection + 1) / totalUnits) * 100).toFixed(1));

    saveTimerRef.current = window.setTimeout(() => {
      void persistProgress({
        book_id: bookId,
        user_id: null,
        cfi: null,
        xpath: null,
        chapter_index: currentSection,
        chapter_href: secInfo?.href ?? null,
        chapter_title: secInfo?.title ?? `Bagian ${currentSection + 1}`,
        percentage: pct,
        page: currentSection + 1,
        snippet_text: null,
        device_id: "desktop",
        updated_at: new Date().toISOString(),
      });
    }, 350);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [bookId, currentSection, persistProgress, session.sections, totalUnits]);

  // Keyboard navigation (ArrowLeft / ArrowRight / PageUp / PageDown)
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
        goToSection(currentSection + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        goToSection(currentSection - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentSection, goToSection]);

  const filteredToc = tocFilter.trim()
    ? session.toc.filter((node) =>
        node.label.toLowerCase().includes(tocFilter.trim().toLowerCase()),
      )
    : session.toc;

  const progressPct =
    totalUnits <= 1
      ? 100
      : Math.round(((currentSection + 1) / totalUnits) * 100);

  const writingModeStyle: React.CSSProperties =
    typography.direction === "verticalrl"
      ? { writingMode: "vertical-rl", textOrientation: "mixed" }
      : { direction: typography.direction === "rtl" ? "rtl" : "ltr" };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Slim Reader Action Bar */}
      <div
        className="flex h-10 shrink-0 items-center justify-between border-b px-3"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("library")}
            className="flex items-center gap-1 rounded border px-2 py-1 text-xs transition-colors hover:opacity-80"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-text)",
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Pustaka</span>
          </button>

          <button
            type="button"
            onClick={() => setTocOpen((v) => !v)}
            title="Toggle Daftar Isi (TOC)"
            className="flex h-7 w-7 items-center justify-center rounded border"
            style={{
              backgroundColor: tocOpen ? "var(--hr-selected)" : "transparent",
              borderColor: tocOpen ? "var(--hr-accent)" : "var(--hr-border)",
              color: tocOpen ? "var(--hr-accent)" : "var(--hr-text-muted)",
            }}
          >
            <ListTree className="h-3.5 w-3.5" />
          </button>

          <div className="min-w-0">
            <div className="truncate text-xs font-semibold">
              {session.metadata.title}
            </div>
            <div
              className="truncate text-[10px]"
              style={{ color: "var(--hr-text-muted)" }}
            >
              {session.metadata.author || session.book.format.toUpperCase()} •{" "}
              {session.sections[currentSection]?.title ??
                `Bagian ${currentSection + 1}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentSection <= 0}
              onClick={() => goToSection(currentSection - 1)}
              className="flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
              title="Sebelumnya (←)"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span
              className="font-mono-hr px-1.5 text-[11px]"
              style={{ color: "var(--hr-text-muted)" }}
            >
              {currentSection + 1} / {totalUnits}
            </span>
            <button
              type="button"
              disabled={currentSection >= totalUnits - 1}
              onClick={() => goToSection(currentSection + 1)}
              className="flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
              title="Berikutnya (→)"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {isReflowable && (
            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              title="Tipografi & Tata Letak"
              className="flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs"
              style={{
                backgroundColor: inspectorOpen
                  ? "var(--hr-selected)"
                  : "var(--hr-bg)",
                borderColor: inspectorOpen
                  ? "var(--hr-accent)"
                  : "var(--hr-border)",
                color: inspectorOpen
                  ? "var(--hr-accent)"
                  : "var(--hr-text-muted)",
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Aa</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split Reader Stage */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {tocOpen && (
          <aside
            className="flex w-60 shrink-0 flex-col border-r"
            style={{
              backgroundColor: "var(--hr-surface)",
              borderColor: "var(--hr-border)",
            }}
          >
            <div
              className="border-b p-2"
              style={{ borderColor: "var(--hr-border-subtle)" }}
            >
              <input
                value={tocFilter}
                onChange={(e) => setTocFilter(e.target.value)}
                placeholder="Filter daftar isi..."
                className="w-full rounded border px-2 py-1 text-xs outline-none"
                style={{
                  backgroundColor: "var(--hr-bg)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text)",
                }}
              />
            </div>
            <div className="flex-1 overflow-y-auto p-1.5">
              {filteredToc.length === 0 ? (
                <div
                  className="px-2 py-4 text-center text-[11px]"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  Tidak ada bab yang cocok.
                </div>
              ) : (
                <TocTree
                  nodes={filteredToc}
                  activeSection={currentSection}
                  onSelectSection={goToSection}
                />
              )}
            </div>
          </aside>
        )}

        {/* Format-Specific Viewport */}
        {isPdf ? (
          <PdfCanvasViewer
            bookId={bookId}
            protocolOrigin={protocolOrigin}
            currentPage={currentSection}
            onTotalPagesLoaded={setPdfPageCount}
          />
        ) : isComic ? (
          <ComicViewer
            bookId={bookId}
            protocolOrigin={protocolOrigin}
            totalPages={totalUnits}
            currentPage={currentSection}
            onChangePage={goToSection}
          />
        ) : (
          <div
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto"
            style={{ backgroundColor: "var(--hr-bg)" }}
          >
            {loadingSection ? (
              <div
                className="flex h-full items-center justify-center text-xs"
                style={{ color: "var(--hr-text-muted)" }}
              >
                Memuat bab...
              </div>
            ) : sectionError ? (
              <div className="mx-auto max-w-xl p-8 text-xs">
                <div
                  className="rounded border p-4"
                  style={{
                    borderColor: "var(--hr-red)",
                    color: "var(--hr-red)",
                  }}
                >
                  {sectionError}
                </div>
              </div>
            ) : (
              <article
                className="hr-reader-prose mx-auto"
                style={{
                  maxWidth:
                    typography.view_mode === "double" ? "1180px" : "820px",
                  paddingLeft: `${typography.margin_horizontal_px}px`,
                  paddingRight: `${typography.margin_horizontal_px}px`,
                  paddingTop: `${typography.margin_vertical_px}px`,
                  paddingBottom: "84px",
                  fontFamily: typography.font_family,
                  fontSize: `${typography.font_size_px}px`,
                  lineHeight: typography.line_height,
                  letterSpacing: `${typography.letter_spacing_px}px`,
                  textAlign:
                    typography.text_align === "justify" ? "justify" : "left",
                  columnCount: typography.view_mode === "double" ? 2 : 1,
                  columnGap: typography.view_mode === "double" ? "48px" : "0px",
                  ["--hr-paragraph-gap" as string]: `${typography.paragraph_spacing_px}px`,
                  ...writingModeStyle,
                }}
                dangerouslySetInnerHTML={{
                  __html: sectionPayload?.html ?? "",
                }}
              />
            )}

            {/* End-of-chapter quick pager */}
            {!loadingSection && !sectionError && (
              <div
                className="mx-auto mb-10 flex max-w-2xl items-center justify-between border-t px-6 pt-4 text-xs"
                style={{ borderColor: "var(--hr-border-subtle)" }}
              >
                <button
                  type="button"
                  disabled={currentSection <= 0}
                  onClick={() => goToSection(currentSection - 1)}
                  className="flex items-center gap-1 rounded border px-3 py-1.5 disabled:opacity-40"
                  style={{
                    backgroundColor: "var(--hr-surface)",
                    borderColor: "var(--hr-border)",
                  }}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Bab Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={currentSection >= totalUnits - 1}
                  onClick={() => goToSection(currentSection + 1)}
                  className="flex items-center gap-1 rounded border px-3 py-1.5 disabled:opacity-40"
                  style={{
                    backgroundColor: "var(--hr-surface)",
                    borderColor: "var(--hr-border)",
                  }}
                >
                  <span>Bab Berikutnya</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {isReflowable && inspectorOpen && (
          <TypographyInspector
            theme={theme}
            typography={typography}
            onChangeTheme={setTheme}
            onPatchTypography={updateTypography}
          />
        )}
      </div>

      {/* Slim Chapter / Page Progress Scrubber */}
      <div
        className="flex h-8 shrink-0 items-center gap-3 border-t px-4 text-[11px]"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
          color: "var(--hr-text-muted)",
        }}
      >
        <span className="font-mono-hr shrink-0">{progressPct}%</span>
        <input
          type="range"
          min={0}
          max={Math.max(totalUnits - 1, 0)}
          value={currentSection}
          onChange={(e) => goToSection(Number(e.target.value))}
          className="flex-1 accent-[var(--hr-accent)]"
        />
        <span className="font-mono-hr shrink-0">
          {currentSection + 1}/{totalUnits}
        </span>
      </div>
    </div>
  );
}
