import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ListTree,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  type BookSearchMatch,
  type SectionPayload,
  type TocNode,
  getBookSection,
  searchInBook,
} from "../../lib/tauri";
import {
  animateContainerScroll,
  applyAntiDriftSearchHighlight,
  buildLocationCfi,
  calculateByteWeightedProgress,
  clearAntiDriftSearchHighlight,
  findFirstVisibleBlock,
  resolveInternalLink,
  resolveXPath,
  splitHrefFragment,
} from "../../lib/readerEngine";
import { type OpenBookTab, useHareadStore } from "../../store/useHareadStore";
import { ComicViewer } from "./ComicViewer";
import { PdfCanvasViewer } from "./PdfCanvasViewer";
import { TocTree, filterTocTree } from "./TocTree";
import { TypographyInspector } from "./TypographyInspector";

interface ReaderWorkspaceProps {
  tab: OpenBookTab;
}

type LeftPanelTab = "toc" | "search";

interface PendingSearchTarget {
  query: string;
  occurrence: number;
}

function measureContentColumnCount(
  scroller: HTMLElement,
  prose: HTMLElement,
  colStep: number,
  colGap: number,
): number {
  let contentSpan = 0;
  try {
    const range = document.createRange();
    range.selectNodeContents(prose);
    const rect = range.getBoundingClientRect();
    if (Number.isFinite(rect.width) && rect.width > 0) {
      contentSpan = rect.width;
    }
  } catch {
    contentSpan = 0;
  }

  if (contentSpan <= 0) {
    contentSpan = scroller.scrollWidth;
  }

  return Math.max(1, Math.round((contentSpan + colGap) / Math.max(colStep, 1)));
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
  const refreshLibrary = useHareadStore((s) => s.refreshLibrary);

  const [tocOpen, setTocOpen] = useState(true);
  const [leftTab, setLeftTab] = useState<LeftPanelTab>("toc");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [tocFilter, setTocFilter] = useState("");
  const [sectionPayload, setSectionPayload] = useState<SectionPayload | null>(
    null,
  );
  const [loadingSection, setLoadingSection] = useState(false);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);
  const [pdfOutline, setPdfOutline] = useState<TocNode[] | null>(null);

  // In-book search state
  const [searchInput, setSearchInput] = useState("");
  const [searchResults, setSearchResults] = useState<BookSearchMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeSearchQuery, setActiveSearchQuery] = useState("");

  // Pagination geometry state (reflowable single / double modes)
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(
    { width: 880, height: 640 },
  );
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [needsTailSpacer, setNeedsTailSpacer] = useState(false);
  const [scrollRatio, setScrollRatio] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const proseRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const cancelAnimRef = useRef<(() => void) | null>(null);
  const lastWheelTurnRef = useRef<number>(0);

  // Pending post-load navigation goals
  const pendingPageGoalRef = useRef<"start" | "end" | null>("start");
  const pendingAnchorRef = useRef<string | null>(null);
  const pendingSearchRef = useRef<PendingSearchTarget | null>(null);
  const pendingRestoreXPathRef = useRef<string | null>(null);
  const restoredBookRef = useRef<string | null>(null);

  const { session, currentSection, bookId } = tab;
  const format = session.book.format.toLowerCase();
  const isPdf = format === "pdf";
  const isComic = format === "cbz" || format === "cbt" || format === "cb7";
  const isReflowable = !isPdf && !isComic;

  const isVerticalMode = typography.direction === "verticalrl";
  const isPaginated =
    isReflowable && typography.view_mode !== "scroll" && !isVerticalMode;
  const isDouble = isPaginated && typography.view_mode === "double";
  const isRtl = typography.direction === "rtl";

  const totalUnits = Math.max(
    isPdf && pdfPageCount ? pdfPageCount : session.sections.length,
    1,
  );

  // Compute pixel-exact multi-column pagination geometry
  const pageMetrics = useMemo(() => {
    const padX = Math.min(
      Math.max(16, typography.margin_horizontal_px),
      Math.floor(stageSize.width * 0.22),
    );
    const padY = Math.min(
      Math.max(12, typography.margin_vertical_px),
      Math.floor(stageSize.height * 0.14),
    );
    const availW = Math.max(260, stageSize.width - padX * 2);
    const availH = Math.max(200, stageSize.height - padY * 2);

    if (isDouble) {
      const colGap = Math.max(36, Math.min(64, Math.floor(availW * 0.06)));
      const colWidth = Math.max(160, Math.floor((availW - colGap) / 2));
      const viewportWidth = colWidth * 2 + colGap;
      const colStep = colWidth + colGap;
      const spreadStride = colStep * 2;
      return {
        padY,
        colGap,
        colWidth,
        viewportWidth,
        viewportHeight: availH,
        colStep,
        stride: spreadStride,
      };
    }

    const colGap = 48;
    const colWidth = Math.min(availW, 860);
    const colStep = colWidth + colGap;
    return {
      padY,
      colGap,
      colWidth,
      viewportWidth: colWidth,
      viewportHeight: availH,
      colStep,
      stride: colStep,
    };
  }, [
    isDouble,
    stageSize.width,
    stageSize.height,
    typography.margin_horizontal_px,
    typography.margin_vertical_px,
  ]);

  // Seed initial XPath restore once per opened book tab
  useEffect(() => {
    if (restoredBookRef.current === bookId) return;
    restoredBookRef.current = bookId;
    setPdfOutline(null);
    setPdfPageCount(null);
    setSearchInput("");
    setSearchResults([]);
    setActiveSearchQuery("");
    clearAntiDriftSearchHighlight();

    const saved = session.progress;
    if (saved && saved.xpath && saved.chapter_index === currentSection) {
      pendingRestoreXPathRef.current = saved.xpath;
    } else {
      pendingRestoreXPathRef.current = null;
    }
  }, [bookId, currentSection, session.progress]);

  // Clean up CSS highlights and animation frame on unmount
  useEffect(() => {
    return () => {
      clearAntiDriftSearchHighlight();
      cancelAnimRef.current?.();
    };
  }, []);

  // Measure reflowable stage dimensions via ResizeObserver
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !isReflowable) return;
    const update = () => {
      setStageSize({
        width: Math.max(320, el.clientWidth),
        height: Math.max(240, el.clientHeight),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isReflowable, tocOpen, inspectorOpen]);

  const scrollToPageIndex = useCallback(
    (pageIdx: number, animated: boolean) => {
      const scroller = scrollerRef.current;
      if (!scroller || !isPaginated) return;
      const clamped = Math.max(
        0,
        Math.min(pageIdx, Math.max(totalPages - 1, 0)),
      );
      const targetLeft = isRtl
        ? -(clamped * pageMetrics.stride)
        : clamped * pageMetrics.stride;

      cancelAnimRef.current?.();
      if (animated) {
        cancelAnimRef.current = animateContainerScroll(
          scroller,
          targetLeft,
          0,
          170,
        );
      } else {
        scroller.scrollLeft = targetLeft;
        scroller.scrollTop = 0;
      }
      setCurrentPage(clamped);
    },
    [isPaginated, isRtl, pageMetrics.stride, totalPages],
  );

  // Jump viewport directly to a DOM element or Range (works in scroll, single, and double)
  const revealDomTarget = useCallback(
    (target: Element | Range, animated = false) => {
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const rect = target.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;
      const scrollerRect = scroller.getBoundingClientRect();

      if (isPaginated) {
        const offsetFromStart = isRtl
          ? scrollerRect.right - rect.right + Math.abs(scroller.scrollLeft)
          : rect.left - scrollerRect.left + scroller.scrollLeft;
        const pageIdx = Math.max(
          0,
          Math.floor(Math.max(0, offsetFromStart + 2) / pageMetrics.stride),
        );
        scrollToPageIndex(pageIdx, animated);
      } else {
        const nextTop = Math.max(
          0,
          scroller.scrollTop + (rect.top - scrollerRect.top) - 28,
        );
        cancelAnimRef.current?.();
        if (animated) {
          cancelAnimRef.current = animateContainerScroll(
            scroller,
            scroller.scrollLeft,
            nextTop,
            170,
          );
        } else {
          scroller.scrollTop = nextTop;
        }
      }
    },
    [isPaginated, isRtl, pageMetrics.stride, scrollToPageIndex],
  );

  const findAnchorElement = useCallback((fragment: string): Element | null => {
    const root = proseRef.current;
    if (!root || !fragment) return null;
    const byId = root.querySelector(`[id="${CSS.escape(fragment)}"]`);
    if (byId) return byId;
    return root.querySelector(`a[name="${CSS.escape(fragment)}"]`);
  }, []);

  const goToSection = useCallback(
    (
      nextIndex: number,
      opts?: { pageGoal?: "start" | "end"; anchor?: string | null },
    ) => {
      const clamped = Math.max(0, Math.min(nextIndex, totalUnits - 1));
      pendingPageGoalRef.current = opts?.pageGoal ?? "start";
      pendingAnchorRef.current = opts?.anchor ?? null;

      if (clamped === currentSection) {
        if (opts?.anchor) {
          const anchorEl = findAnchorElement(opts.anchor);
          if (anchorEl) revealDomTarget(anchorEl, true);
        } else if (isPaginated) {
          scrollToPageIndex(
            opts?.pageGoal === "end" ? Math.max(totalPages - 1, 0) : 0,
            true,
          );
        } else if (scrollerRef.current) {
          scrollerRef.current.scrollTop = 0;
        }
        return;
      }

      setTabSection(bookId, clamped);
    },
    [
      bookId,
      currentSection,
      findAnchorElement,
      isPaginated,
      revealDomTarget,
      scrollToPageIndex,
      setTabSection,
      totalPages,
      totalUnits,
    ],
  );

  const nextStep = useCallback(() => {
    if (isPaginated) {
      if (currentPage < totalPages - 1) {
        scrollToPageIndex(currentPage + 1, true);
        return;
      }
      if (currentSection < totalUnits - 1) {
        goToSection(currentSection + 1, { pageGoal: "start" });
      }
      return;
    }
    if (currentSection < totalUnits - 1) {
      goToSection(currentSection + 1, { pageGoal: "start" });
    }
  }, [
    currentPage,
    currentSection,
    goToSection,
    isPaginated,
    scrollToPageIndex,
    totalPages,
    totalUnits,
  ]);

  const prevStep = useCallback(() => {
    if (isPaginated) {
      if (currentPage > 0) {
        scrollToPageIndex(currentPage - 1, true);
        return;
      }
      if (currentSection > 0) {
        goToSection(currentSection - 1, { pageGoal: "end" });
      }
      return;
    }
    if (currentSection > 0) {
      goToSection(currentSection - 1, { pageGoal: "start" });
    }
  }, [
    currentPage,
    currentSection,
    goToSection,
    isPaginated,
    scrollToPageIndex,
    totalUnits,
  ]);

  // Load reflowable section HTML + scoped CSS from Rust via IPC
  useEffect(() => {
    if (!isReflowable) return;
    let cancelled = false;
    setLoadingSection(true);
    setSectionError(null);
    setNeedsTailSpacer(false);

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

  // Recompute total column/spread count & execute pending jump (XPath / anchor / search / end-of-chapter)
  useLayoutEffect(() => {
    if (!isReflowable || loadingSection || sectionError || !sectionPayload) {
      return;
    }

    const measureAndPosition = () => {
      const scroller = scrollerRef.current;
      const prose = proseRef.current;
      if (!scroller || !prose) return;

      let computedTotalPages = 1;
      if (isPaginated) {
        const approxCols = measureContentColumnCount(
          scroller,
          prose,
          pageMetrics.colStep,
          pageMetrics.colGap,
        );
        if (isDouble) {
          computedTotalPages = Math.max(1, Math.ceil(approxCols / 2));
          setNeedsTailSpacer(approxCols % 2 === 1);
        } else {
          computedTotalPages = approxCols;
          setNeedsTailSpacer(false);
        }
        setTotalPages(computedTotalPages);
      } else {
        setTotalPages(1);
        setCurrentPage(0);
        setNeedsTailSpacer(false);
      }

      // Priority 1: Pending search match highlight + jump
      if (pendingSearchRef.current) {
        const { query, occurrence } = pendingSearchRef.current;
        pendingSearchRef.current = null;
        const range = applyAntiDriftSearchHighlight(prose, query, occurrence);
        if (range) {
          revealDomTarget(range, false);
          return;
        }
      } else if (activeSearchQuery) {
        applyAntiDriftSearchHighlight(prose, activeSearchQuery, 0);
      }

      // Priority 2: Pending #fragment anchor jump
      if (pendingAnchorRef.current) {
        const frag = pendingAnchorRef.current;
        pendingAnchorRef.current = null;
        const el = findAnchorElement(frag);
        if (el) {
          revealDomTarget(el, false);
          return;
        }
      }

      // Priority 3: Pending XPath reopen restoration
      if (pendingRestoreXPathRef.current) {
        const xpath = pendingRestoreXPathRef.current;
        pendingRestoreXPathRef.current = null;
        const el = resolveXPath(xpath, prose);
        if (el) {
          revealDomTarget(el, false);
          return;
        }
      }

      // Priority 4: Start vs End page goal when turning across chapters
      if (isPaginated) {
        const goal = pendingPageGoalRef.current;
        pendingPageGoalRef.current = null;
        const targetIdx =
          goal === "end"
            ? Math.max(computedTotalPages - 1, 0)
            : Math.min(currentPage, Math.max(computedTotalPages - 1, 0));
        const finalIdx = goal === "start" ? 0 : targetIdx;
        const targetLeft = isRtl
          ? -(finalIdx * pageMetrics.stride)
          : finalIdx * pageMetrics.stride;
        scroller.scrollLeft = targetLeft;
        scroller.scrollTop = 0;
        setCurrentPage(finalIdx);
      } else {
        if (pendingPageGoalRef.current === "start") {
          scroller.scrollTop = 0;
          setScrollRatio(0);
        }
        pendingPageGoalRef.current = null;
      }
    };

    const raf1 = requestAnimationFrame(() => {
      measureAndPosition();
    });

    // Re-measure once images inside the chapter finish decoding
    const proseEl = proseRef.current;
    const imgs = proseEl ? Array.from(proseEl.querySelectorAll("img")) : [];
    const onImgLoad = () => {
      requestAnimationFrame(() => {
        const scroller = scrollerRef.current;
        const prose = proseRef.current;
        if (!scroller || !prose || !isPaginated) return;
        const approxCols = measureContentColumnCount(
          scroller,
          prose,
          pageMetrics.colStep,
          pageMetrics.colGap,
        );
        const pages = isDouble
          ? Math.max(1, Math.ceil(approxCols / 2))
          : approxCols;
        setTotalPages(pages);
        if (isDouble) setNeedsTailSpacer(approxCols % 2 === 1);
      });
    };
    imgs.forEach((img) => {
      if (!img.complete) img.addEventListener("load", onImgLoad);
    });

    return () => {
      cancelAnimationFrame(raf1);
      imgs.forEach((img) => img.removeEventListener("load", onImgLoad));
    };
    // Intentionally excludes `currentPage` so page turns don't re-trigger full section positioning
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isReflowable,
    loadingSection,
    sectionError,
    sectionPayload,
    isPaginated,
    isDouble,
    isRtl,
    pageMetrics.colGap,
    pageMetrics.colStep,
    pageMetrics.stride,
    pageMetrics.viewportHeight,
    typography.font_family,
    typography.font_size_px,
    typography.line_height,
    typography.letter_spacing_px,
    typography.paragraph_spacing_px,
    typography.text_align,
    typography.direction,
  ]);

  // Compute live byte-weighted progress ratio
  const intraSectionRatio = useMemo(() => {
    if (!isReflowable) return 1;
    if (isPaginated) {
      if (totalPages <= 1) return 1;
      return currentPage / (totalPages - 1);
    }
    return scrollRatio;
  }, [currentPage, isPaginated, isReflowable, scrollRatio, totalPages]);

  const computedProgressPct = useMemo(() => {
    if (isReflowable && session.sections.length > 0) {
      return calculateByteWeightedProgress(
        session.sections,
        currentSection,
        intraSectionRatio,
      );
    }
    if (totalUnits <= 1) return 100;
    return Number((((currentSection + 1) / totalUnits) * 100).toFixed(1));
  }, [
    currentSection,
    intraSectionRatio,
    isReflowable,
    session.sections,
    totalUnits,
  ]);

  // Debounced auto-save precision reading progress (XPath + CFI + byte-weighted %) to SQLite
  useEffect(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }

    const secInfo = session.sections[currentSection];
    saveTimerRef.current = window.setTimeout(() => {
      let xpath: string | null = null;
      let cfi: string | null = null;
      let snippet: string | null = null;

      if (isReflowable && scrollerRef.current && proseRef.current) {
        const visible = findFirstVisibleBlock(
          scrollerRef.current,
          proseRef.current,
          typography.view_mode,
        );
        if (visible) {
          xpath = visible.xpath;
          snippet = visible.snippet;
          cfi = buildLocationCfi(
            currentSection,
            visible.xpath,
            currentPage + 1,
          );
        } else {
          cfi = buildLocationCfi(currentSection, "/root", currentPage + 1);
        }
      }

      void persistProgress({
        book_id: bookId,
        user_id: null,
        cfi,
        xpath,
        chapter_index: currentSection,
        chapter_href: secInfo?.href ?? null,
        chapter_title: secInfo?.title ?? `Bagian ${currentSection + 1}`,
        percentage: computedProgressPct,
        page: isPaginated ? currentPage + 1 : currentSection + 1,
        snippet_text: snippet,
        device_id: "desktop",
        updated_at: new Date().toISOString(),
      });
    }, 380);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [
    bookId,
    computedProgressPct,
    currentPage,
    currentSection,
    isPaginated,
    isReflowable,
    persistProgress,
    session.sections,
    typography.view_mode,
  ]);

  // Keyboard shortcuts: Page stepping + Ctrl+F in-book search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        if (isReflowable) {
          e.preventDefault();
          setTocOpen(true);
          setLeftTab("search");
          requestAnimationFrame(() => searchInputRef.current?.focus());
        }
        return;
      }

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
        if (isRtl && e.key === "ArrowRight") {
          prevStep();
        } else {
          nextStep();
        }
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        if (isRtl && e.key === "ArrowLeft") {
          nextStep();
        } else {
          prevStep();
        }
      } else if (e.key === " " && isPaginated) {
        e.preventDefault();
        if (e.shiftKey) {
          prevStep();
        } else {
          nextStep();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPaginated, isReflowable, isRtl, nextStep, prevStep]);

  // Debounced full-text in-book search via Rust backend
  useEffect(() => {
    if (!isReflowable || leftTab !== "search") return;
    const trimmed = searchInput.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      if (!trimmed) {
        setActiveSearchQuery("");
        clearAntiDriftSearchHighlight();
      }
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchInBook(bookId, trimmed, 100)
        .then((matches) => {
          if (!cancelled) {
            setSearchResults(matches);
            setSearching(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSearchResults([]);
            setSearching(false);
          }
        });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bookId, isReflowable, leftTab, searchInput]);

  // Handle clicking an internal <a href="..."> inside EPUB/HTML prose
  const handleProseClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (anchor) {
        const rawHref = anchor.getAttribute("href");
        if (!rawHref) return;
        const resolved = resolveInternalLink(
          currentSection,
          sectionPayload?.href ?? "",
          rawHref,
          session.sections,
        );
        if (resolved) {
          e.preventDefault();
          goToSection(resolved.sectionIndex, {
            pageGoal: "start",
            anchor: resolved.fragment,
          });
        } else if (
          rawHref.startsWith("http://") ||
          rawHref.startsWith("https://")
        ) {
          e.preventDefault();
        }
        return;
      }

      // Subtle left/right edge click page turning in paginated mode (when not selecting text)
      if (!isPaginated || !stageRef.current) return;
      const sel = window.getSelection()?.toString();
      if (sel && sel.length > 0) return;

      const rect = stageRef.current.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(rect.width, 1);
      if (relX < 0.14) {
        if (isRtl) nextStep();
        else prevStep();
      } else if (relX > 0.86) {
        if (isRtl) prevStep();
        else nextStep();
      }
    },
    [
      currentSection,
      goToSection,
      isPaginated,
      isRtl,
      nextStep,
      prevStep,
      sectionPayload?.href,
      session.sections,
    ],
  );

  // Debounced mouse wheel page turning in paginated mode
  const handlePaginatedWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (!isPaginated) return;
      const delta =
        Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(delta) < 12) return;
      e.preventDefault();

      const now = performance.now();
      if (now - lastWheelTurnRef.current < 150) return;
      lastWheelTurnRef.current = now;

      if (delta > 0) {
        nextStep();
      } else {
        prevStep();
      }
    },
    [isPaginated, nextStep, prevStep],
  );

  const handleScrollContainerScroll = useCallback(() => {
    if (isPaginated || !scrollerRef.current) return;
    const el = scrollerRef.current;
    const maxScroll = Math.max(el.scrollHeight - el.clientHeight, 0);
    if (maxScroll <= 0) {
      setScrollRatio(1);
    } else {
      setScrollRatio(Math.min(1, Math.max(0, el.scrollTop / maxScroll)));
    }
  }, [isPaginated]);

  const handleSelectTocNode = useCallback(
    (node: TocNode) => {
      if (typeof node.section_index !== "number") return;
      const { fragment } = splitHrefFragment(node.href);
      goToSection(node.section_index, {
        pageGoal: "start",
        anchor: fragment,
      });
    },
    [goToSection],
  );

  const handleSelectSearchMatch = useCallback(
    (match: BookSearchMatch) => {
      const q = searchInput.trim();
      if (!q) return;
      setActiveSearchQuery(q);
      pendingSearchRef.current = {
        query: q,
        occurrence: match.occurrence_in_section,
      };
      if (match.section_index === currentSection) {
        if (proseRef.current) {
          const range = applyAntiDriftSearchHighlight(
            proseRef.current,
            q,
            match.occurrence_in_section,
          );
          pendingSearchRef.current = null;
          if (range) revealDomTarget(range, true);
        }
      } else {
        setTabSection(bookId, match.section_index);
      }
    },
    [bookId, currentSection, revealDomTarget, searchInput, setTabSection],
  );

  const handlePdfCoverSaved = useCallback(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  const effectiveToc = useMemo(() => {
    if (isPdf && pdfOutline && pdfOutline.length > 0) {
      return pdfOutline;
    }
    return session.toc;
  }, [isPdf, pdfOutline, session.toc]);

  const filteredToc = useMemo(
    () => filterTocTree(effectiveToc, tocFilter),
    [effectiveToc, tocFilter],
  );

  const scopedCssText = useMemo(() => {
    const sheets = sectionPayload?.scoped_css;
    if (!sheets || sheets.length === 0) return "";
    return sheets.join("\n");
  }, [sectionPayload?.scoped_css]);

  const writingModeStyle: React.CSSProperties =
    typography.direction === "verticalrl"
      ? { writingMode: "vertical-rl", textOrientation: "mixed" }
      : { direction: typography.direction === "rtl" ? "rtl" : "ltr" };

  const canGoPrev = isPaginated
    ? currentPage > 0 || currentSection > 0
    : currentSection > 0;
  const canGoNext = isPaginated
    ? currentPage < totalPages - 1 || currentSection < totalUnits - 1
    : currentSection < totalUnits - 1;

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
            title="Toggle Panel Kiri (Daftar Isi / Cari Teks)"
            className="flex h-7 w-7 items-center justify-center rounded border"
            style={{
              backgroundColor: tocOpen ? "var(--hr-selected)" : "transparent",
              borderColor: tocOpen ? "var(--hr-accent)" : "var(--hr-border)",
              color: tocOpen ? "var(--hr-accent)" : "var(--hr-text-muted)",
            }}
          >
            <ListTree className="h-3.5 w-3.5" />
          </button>

          {isReflowable && (
            <button
              type="button"
              onClick={() => {
                setTocOpen(true);
                setLeftTab("search");
                requestAnimationFrame(() => searchInputRef.current?.focus());
              }}
              title="Cari Teks Dalam Buku (Ctrl+F)"
              className="flex h-7 w-7 items-center justify-center rounded border"
              style={{
                backgroundColor:
                  tocOpen && leftTab === "search"
                    ? "var(--hr-selected)"
                    : "transparent",
                borderColor:
                  tocOpen && leftTab === "search"
                    ? "var(--hr-accent)"
                    : "var(--hr-border)",
                color:
                  tocOpen && leftTab === "search"
                    ? "var(--hr-accent)"
                    : "var(--hr-text-muted)",
              }}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          )}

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
              disabled={!canGoPrev}
              onClick={prevStep}
              className="flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
              title="Halaman/Bab Sebelumnya (←)"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span
              className="font-mono-hr px-1.5 text-[11px]"
              style={{ color: "var(--hr-text-muted)" }}
            >
              {isPaginated
                ? `Hal ${currentPage + 1}/${totalPages} · Bab ${currentSection + 1}/${totalUnits}`
                : `${currentSection + 1} / ${totalUnits}`}
            </span>
            <button
              type="button"
              disabled={!canGoNext}
              onClick={nextStep}
              className="flex h-7 w-7 items-center justify-center rounded border disabled:opacity-40"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
              title="Halaman/Bab Berikutnya (→)"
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
            className="flex w-64 shrink-0 flex-col border-r"
            style={{
              backgroundColor: "var(--hr-surface)",
              borderColor: "var(--hr-border)",
            }}
          >
            {/* Left Sidebar Tab Switcher: Daftar Isi | Cari Teks */}
            <div
              className="flex border-b p-1 text-[11px]"
              style={{ borderColor: "var(--hr-border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => setLeftTab("toc")}
                className="flex flex-1 items-center justify-center gap-1 rounded py-1 font-medium transition-colors"
                style={{
                  backgroundColor:
                    leftTab === "toc" ? "var(--hr-selected)" : "transparent",
                  color:
                    leftTab === "toc"
                      ? "var(--hr-accent)"
                      : "var(--hr-text-muted)",
                }}
              >
                <ListTree className="h-3 w-3" />
                <span>Daftar Isi</span>
              </button>
              {isReflowable && (
                <button
                  type="button"
                  onClick={() => {
                    setLeftTab("search");
                    requestAnimationFrame(() =>
                      searchInputRef.current?.focus(),
                    );
                  }}
                  className="flex flex-1 items-center justify-center gap-1 rounded py-1 font-medium transition-colors"
                  style={{
                    backgroundColor:
                      leftTab === "search"
                        ? "var(--hr-selected)"
                        : "transparent",
                    color:
                      leftTab === "search"
                        ? "var(--hr-accent)"
                        : "var(--hr-text-muted)",
                  }}
                >
                  <Search className="h-3 w-3" />
                  <span>Cari Teks</span>
                </button>
              )}
            </div>

            {leftTab === "toc" || !isReflowable ? (
              <>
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
                      onSelectNode={handleSelectTocNode}
                    />
                  )}
                </div>
              </>
            ) : (
              <>
                <div
                  className="border-b p-2"
                  style={{ borderColor: "var(--hr-border-subtle)" }}
                >
                  <div className="relative flex items-center">
                    <input
                      ref={searchInputRef}
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Cari frasa di seluruh buku..."
                      className="w-full rounded border py-1 pr-7 pl-2 text-xs outline-none"
                      style={{
                        backgroundColor: "var(--hr-bg)",
                        borderColor: "var(--hr-border)",
                        color: "var(--hr-text)",
                      }}
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput("");
                          setSearchResults([]);
                          setActiveSearchQuery("");
                          clearAntiDriftSearchHighlight();
                        }}
                        className="absolute right-1.5 rounded p-0.5 hover:opacity-80"
                        style={{ color: "var(--hr-text-muted)" }}
                        title="Bersihkan Pencarian"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div
                    className="mt-1 flex items-center justify-between text-[10px]"
                    style={{ color: "var(--hr-text-faint)" }}
                  >
                    <span>
                      {searching
                        ? "Mencari di Rust..."
                        : searchInput.trim().length < 2
                          ? "Ketik min. 2 karakter"
                          : `${searchResults.length} hasil ditemukan`}
                    </span>
                    <span className="font-mono-hr">Ctrl+F</span>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-1.5">
                  {searchResults.length === 0 &&
                  !searching &&
                  searchInput.trim().length >= 2 ? (
                    <div
                      className="px-2 py-4 text-center text-[11px]"
                      style={{ color: "var(--hr-text-faint)" }}
                    >
                      Tidak ditemukan kecocokan.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {searchResults.map((match, idx) => (
                        <button
                          key={`${match.section_index}-${match.occurrence_in_section}-${idx}`}
                          type="button"
                          onClick={() => handleSelectSearchMatch(match)}
                          className="rounded border p-2 text-left transition-colors hover:opacity-90"
                          style={{
                            backgroundColor: "var(--hr-bg)",
                            borderColor: "var(--hr-border-subtle)",
                          }}
                        >
                          <div
                            className="truncate text-[10px] font-semibold"
                            style={{ color: "var(--hr-accent)" }}
                          >
                            {match.section_title}
                          </div>
                          <div
                            className="mt-0.5 line-clamp-3 text-[11px] leading-snug"
                            style={{ color: "var(--hr-text-muted)" }}
                          >
                            {match.snippet}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </aside>
        )}

        {/* Format-Specific Viewport */}
        {isPdf ? (
          <PdfCanvasViewer
            bookId={bookId}
            protocolOrigin={protocolOrigin}
            currentPage={currentSection}
            hasCover={Boolean(session.book.cover_hash)}
            onTotalPagesLoaded={setPdfPageCount}
            onOutlineLoaded={setPdfOutline}
            onChangePage={(page) => goToSection(page)}
            onCoverSaved={handlePdfCoverSaved}
          />
        ) : isComic ? (
          <ComicViewer
            bookId={bookId}
            protocolOrigin={protocolOrigin}
            totalPages={totalUnits}
            currentPage={currentSection}
            onChangePage={(page) => goToSection(page)}
          />
        ) : (
          <div
            ref={stageRef}
            onWheel={isPaginated ? handlePaginatedWheel : undefined}
            className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
            style={{ backgroundColor: "var(--hr-bg)" }}
          >
            {/* Scoped book stylesheet injection (.hr-book-scope) */}
            {scopedCssText && (
              <style data-haread-book-css="true">{scopedCssText}</style>
            )}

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
            ) : isPaginated ? (
              /* True Horizontal Multi-Column Paginated Stage (Single / Double) */
              <div
                className="flex flex-1 items-center justify-center overflow-hidden"
                style={{
                  paddingTop: `${pageMetrics.padY}px`,
                  paddingBottom: `${pageMetrics.padY}px`,
                }}
                onClick={handleProseClick}
              >
                <div
                  ref={scrollerRef}
                  className="hr-paginated-viewport overflow-hidden"
                  style={{
                    width: `${pageMetrics.viewportWidth}px`,
                    height: `${pageMetrics.viewportHeight}px`,
                    direction: isRtl ? "rtl" : "ltr",
                  }}
                >
                  <div
                    style={{
                      width: `${pageMetrics.viewportWidth}px`,
                      height: `${pageMetrics.viewportHeight}px`,
                      columnWidth: `${pageMetrics.colWidth}px`,
                      columnGap: `${pageMetrics.colGap}px`,
                      columnFill: "auto",
                    }}
                  >
                    <article
                      ref={proseRef}
                      className="hr-book-scope hr-reader-prose"
                      style={{
                        fontFamily: typography.font_family,
                        fontSize: `${typography.font_size_px}px`,
                        lineHeight: typography.line_height,
                        letterSpacing: `${typography.letter_spacing_px}px`,
                        textAlign:
                          typography.text_align === "justify"
                            ? "justify"
                            : "left",
                        ["--hr-paragraph-gap" as string]: `${typography.paragraph_spacing_px}px`,
                        ...writingModeStyle,
                      }}
                      dangerouslySetInnerHTML={{
                        __html: sectionPayload?.html ?? "",
                      }}
                    />
                    {/* Odd-column tail spacer inside multi-column container for Double spread parity */}
                    {isDouble && needsTailSpacer && (
                      <div
                        aria-hidden="true"
                        style={{
                          breakBefore: "column",
                          height: "1px",
                          width: "1px",
                        }}
                      />
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* Continuous Vertical Scroll (or Vertical-RL) Stage */
              <div
                ref={scrollerRef}
                onScroll={handleScrollContainerScroll}
                onClick={handleProseClick}
                className="flex-1 overflow-y-auto"
              >
                <article
                  ref={proseRef}
                  className="hr-book-scope hr-reader-prose mx-auto"
                  style={{
                    maxWidth: "820px",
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
                    ["--hr-paragraph-gap" as string]: `${typography.paragraph_spacing_px}px`,
                    ...writingModeStyle,
                  }}
                  dangerouslySetInnerHTML={{
                    __html: sectionPayload?.html ?? "",
                  }}
                />

                {/* End-of-chapter quick pager */}
                <div
                  className="mx-auto mb-10 flex max-w-2xl items-center justify-between border-t px-6 pt-4 text-xs"
                  style={{ borderColor: "var(--hr-border-subtle)" }}
                >
                  <button
                    type="button"
                    disabled={currentSection <= 0}
                    onClick={() =>
                      goToSection(currentSection - 1, { pageGoal: "start" })
                    }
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
                    onClick={() =>
                      goToSection(currentSection + 1, { pageGoal: "start" })
                    }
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
        <span className="font-mono-hr shrink-0">
          {computedProgressPct.toFixed(1)}%
        </span>
        <input
          type="range"
          min={0}
          max={
            isPaginated && totalUnits === 1
              ? Math.max(totalPages - 1, 0)
              : Math.max(totalUnits - 1, 0)
          }
          value={isPaginated && totalUnits === 1 ? currentPage : currentSection}
          onChange={(e) => {
            const val = Number(e.target.value);
            if (isPaginated && totalUnits === 1) {
              scrollToPageIndex(val, false);
            } else {
              goToSection(val, { pageGoal: "start" });
            }
          }}
          className="flex-1 accent-[var(--hr-accent)]"
        />
        <span className="font-mono-hr shrink-0">
          {isPaginated
            ? `Hal ${currentPage + 1}/${totalPages} · ${currentSection + 1}/${totalUnits}`
            : `${currentSection + 1}/${totalUnits}`}
        </span>
      </div>
    </div>
  );
}
