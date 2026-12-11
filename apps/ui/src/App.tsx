import { useCallback, useEffect, useMemo, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import {
  AlertTriangle,
  BarChart3,
  BookMarked,
  BookOpen,
  Clock,
  Cloud,
  Command,
  FilePlus2,
  FolderPlus,
  Highlighter,
  LayoutGrid,
  List,
  PanelLeft,
  Palette,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { CommandPalette } from "./components/command/CommandPalette";
import { BookCard } from "./components/library/BookCard";
import { NotesWorkspace } from "./components/library/NotesWorkspace";
import { SettingsPanel } from "./components/library/SettingsPanel";
import { StatsDashboard } from "./components/library/StatsDashboard";
import { ReaderWorkspace } from "./components/reader/ReaderWorkspace";
import {
  type HdzInspectReport,
  buildHareadUrl,
  importBookHdzPath,
  inspectBookHdzPath,
  isTauriRuntime,
  pickAndInspectHdz,
} from "./lib/tauri";
import { type NavSection, useHareadStore } from "./store/useHareadStore";

const SUPPORTED_DROP_EXTENSIONS = new Set([
  "epub",
  "pdf",
  "cbz",
  "cbt",
  "cb7",
  "txt",
  "md",
  "markdown",
  "html",
  "htm",
  "xhtml",
  "mhtml",
  "mht",
  "fb2",
  "hdz",
]);

function filterSupportedDropPaths(paths: string[]): string[] {
  return paths.filter((p) => {
    const ext = p.split(".").pop()?.toLowerCase() ?? "";
    return SUPPORTED_DROP_EXTENSIONS.has(ext);
  });
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ReactNode }[] = [
  { id: "all", label: "All Books", icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: "recent", label: "Recent", icon: <Clock className="h-3.5 w-3.5" /> },
  {
    id: "favorites",
    label: "Favorites",
    icon: <Star className="h-3.5 w-3.5" />,
  },
  {
    id: "notes",
    label: "Highlights & Notes",
    icon: <Highlighter className="h-3.5 w-3.5" />,
  },
  {
    id: "stats",
    label: "Reading Stats",
    icon: <BarChart3 className="h-3.5 w-3.5" />,
  },
  {
    id: "sync",
    label: "Cloud & Infrastructure",
    icon: <Cloud className="h-3.5 w-3.5" />,
  },
  {
    id: "settings",
    label: "Settings",
    icon: <Settings className="h-3.5 w-3.5" />,
  },
  { id: "trash", label: "Trash", icon: <Trash2 className="h-3.5 w-3.5" /> },
];

const SUPPORTED_TIERS = [
  {
    tier: "Tier 1 (Aktif — Native Rust)",
    formats: [
      "EPUB",
      "PDF",
      "CBZ",
      "CBT",
      "CB7",
      "TXT",
      "MD",
      "HTML",
      "MHTML",
      "FB2",
      "HDZ",
    ],
    color: "var(--hr-green)",
  },
  {
    tier: "Tier 2 (Phase 4)",
    formats: [
      "CBR",
      "MOBI",
      "AZW3",
      "DOCX",
      "RTF",
      "UMD",
      "CHM",
      "XPS",
      "DJVU",
    ],
    color: "var(--hr-amber)",
  },
  {
    tier: "Tier 3 (Phase 4+ OCR)",
    formats: ["DOC", "OFD", "PPTX", "PDF Reflow", "Local OCR"],
    color: "var(--hr-purple)",
  },
];

export function App() {
  const theme = useHareadStore((s) => s.theme);
  const settings = useHareadStore((s) => s.settings);
  const customFonts = useHareadStore((s) => s.customFonts);
  const activeNav = useHareadStore((s) => s.activeNav);
  const activeShelfId = useHareadStore((s) => s.activeShelfId);
  const sidebarOpen = useHareadStore((s) => s.sidebarOpen);
  const viewMode = useHareadStore((s) => s.viewMode);
  const searchQuery = useHareadStore((s) => s.searchQuery);
  const appInfo = useHareadStore((s) => s.appInfo);
  const books = useHareadStore((s) => s.books);
  const deletedBooks = useHareadStore((s) => s.deletedBooks);
  const shelfBooks = useHareadStore((s) => s.shelfBooks);
  const shelves = useHareadStore((s) => s.shelves);
  const progressByBookId = useHareadStore((s) => s.progressByBookId);
  const aiPresets = useHareadStore((s) => s.aiPresets);
  const openTabs = useHareadStore((s) => s.openTabs);
  const activeTabId = useHareadStore((s) => s.activeTabId);
  const importing = useHareadStore((s) => s.importing);
  const statusMessage = useHareadStore((s) => s.statusMessage);

  const bootstrap = useHareadStore((s) => s.bootstrap);
  const cycleTheme = useHareadStore((s) => s.cycleTheme);
  const setTheme = useHareadStore((s) => s.setTheme);
  const updateSettings = useHareadStore((s) => s.updateSettings);
  const addGlobalNoteTag = useHareadStore((s) => s.addGlobalNoteTag);
  const refreshCustomFonts = useHareadStore((s) => s.refreshCustomFonts);
  const refreshLibrary = useHareadStore((s) => s.refreshLibrary);
  const setActiveNav = useHareadStore((s) => s.setActiveNav);
  const selectShelf = useHareadStore((s) => s.selectShelf);
  const toggleSidebar = useHareadStore((s) => s.toggleSidebar);
  const setViewMode = useHareadStore((s) => s.setViewMode);
  const setCommandPaletteOpen = useHareadStore((s) => s.setCommandPaletteOpen);
  const setSearchQuery = useHareadStore((s) => s.setSearchQuery);
  const setActiveTab = useHareadStore((s) => s.setActiveTab);
  const setStatusMessage = useHareadStore((s) => s.setStatusMessage);
  const importViaDialog = useHareadStore((s) => s.importViaDialog);
  const importPaths = useHareadStore((s) => s.importPaths);
  const openBookInTab = useHareadStore((s) => s.openBookInTab);
  const openBookAtLocation = useHareadStore((s) => s.openBookAtLocation);
  const closeBookTab = useHareadStore((s) => s.closeBookTab);
  const toggleFavorite = useHareadStore((s) => s.toggleFavorite);
  const togglePinned = useHareadStore((s) => s.togglePinned);
  const setBookReadStatus = useHareadStore((s) => s.setBookReadStatus);
  const exportHdzPackage = useHareadStore((s) => s.exportHdzPackage);
  const moveToTrash = useHareadStore((s) => s.moveToTrash);
  const restoreFromTrash = useHareadStore((s) => s.restoreFromTrash);
  const deletePermanently = useHareadStore((s) => s.deletePermanently);
  const addShelf = useHareadStore((s) => s.addShelf);
  const removeShelf = useHareadStore((s) => s.removeShelf);
  const addBookToShelf = useHareadStore((s) => s.addBookToShelf);

  const [creatingShelf, setCreatingShelf] = useState(false);
  const [newShelfName, setNewShelfName] = useState("");
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [pendingHdzConflicts, setPendingHdzConflicts] = useState<
    HdzInspectReport[]
  >([]);
  const [resolvingHdz, setResolvingHdz] = useState(false);

  const activeHdzConflict = pendingHdzConflicts[0] ?? null;

  const inspectAndImportHdzList = useCallback(
    async (paths: string[]) => {
      for (const path of paths) {
        try {
          const report = await inspectBookHdzPath(path);
          if (report.existing_book_id) {
            setPendingHdzConflicts((prev) => [...prev, report]);
          } else {
            const rep = await importBookHdzPath(report.source_path, "merge");
            await refreshLibrary();
            setStatusMessage(
              `Paket .hdz "${report.book_title}" diimpor (${rep.imported_notes} catatan, ${rep.imported_bookmarks} bookmark, ${rep.imported_vocab} kosakata).`,
            );
          }
        } catch (err) {
          setStatusMessage(`Gagal memeriksa paket .hdz: ${String(err)}`);
        }
      }
    },
    [refreshLibrary, setStatusMessage],
  );

  const handlePickAndImportHdz = useCallback(async () => {
    try {
      const report = await pickAndInspectHdz();
      if (!report) return;
      if (report.existing_book_id) {
        setPendingHdzConflicts((prev) => [...prev, report]);
        return;
      }
      const rep = await importBookHdzPath(report.source_path, "merge");
      await refreshLibrary();
      setStatusMessage(
        `Paket .hdz "${report.book_title}" diimpor (${rep.imported_notes} catatan, ${rep.imported_bookmarks} bookmark, ${rep.imported_vocab} kosakata).`,
      );
    } catch (err) {
      setStatusMessage(`Gagal mengimpor paket .hdz: ${String(err)}`);
    }
  }, [refreshLibrary, setStatusMessage]);

  const handleResolveHdzConflict = useCallback(
    async (policy: "merge" | "skip") => {
      const current = pendingHdzConflicts[0];
      if (!current || resolvingHdz) return;
      setResolvingHdz(true);
      try {
        const rep = await importBookHdzPath(current.source_path, policy);
        await refreshLibrary();
        if (rep.skipped_book) {
          setStatusMessage(
            `Impor paket .hdz "${current.book_title}" dilewati (duplikat MD5).`,
          );
        } else {
          setStatusMessage(
            `Paket .hdz digabungkan: +${rep.imported_notes} catatan, +${rep.imported_bookmarks} bookmark, +${rep.imported_vocab} kosakata (${rep.skipped_duplicates} duplikat dilewati).`,
          );
        }
      } catch (err) {
        setStatusMessage(`Gagal mengimpor paket .hdz: ${String(err)}`);
      } finally {
        setPendingHdzConflicts((prev) => prev.slice(1));
        setResolvingHdz(false);
      }
    },
    [pendingHdzConflicts, refreshLibrary, resolvingHdz, setStatusMessage],
  );

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Native OS Drag-and-Drop file import via Tauri v2 Webview events
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;

    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (disposed) return;
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setIsDraggingFiles(true);
        } else if (payload.type === "leave") {
          setIsDraggingFiles(false);
        } else if (payload.type === "drop") {
          setIsDraggingFiles(false);
          const supported = filterSupportedDropPaths(payload.paths);
          if (supported.length > 0) {
            const hdzPaths = supported.filter((p) =>
              p.toLowerCase().endsWith(".hdz"),
            );
            const regularPaths = supported.filter(
              (p) => !p.toLowerCase().endsWith(".hdz"),
            );
            if (regularPaths.length > 0) {
              void importPaths(regularPaths);
            }
            if (hdzPaths.length > 0) {
              void inspectAndImportHdzList(hdzPaths);
            }
          } else if (payload.paths.length > 0) {
            setStatusMessage(
              "Format file tidak didukung. Gunakan EPUB, PDF, CBZ/CBT/CB7, TXT, MD, HTML, MHTML, FB2, atau HDZ.",
            );
          }
        }
      })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {
        // Non-fatal in preview environments
      });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [importPaths, inspectAndImportHdzList, setStatusMessage]);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [statusMessage, setStatusMessage]);

  const activeBookTab = useMemo(
    () => openTabs.find((t) => t.bookId === activeTabId) ?? null,
    [openTabs, activeTabId],
  );

  const displayedBooks = useMemo(() => {
    if (activeNav === "trash") return deletedBooks;
    if (activeShelfId) return shelfBooks;
    if (activeNav === "favorites") return books.filter((b) => b.is_favorite);
    if (activeNav === "recent") {
      return [...books]
        .filter((b) => b.last_opened_at)
        .sort((a, b) =>
          (b.last_opened_at ?? "").localeCompare(a.last_opened_at ?? ""),
        );
    }
    return books;
  }, [activeNav, activeShelfId, books, deletedBooks, shelfBooks]);

  const protocolOrigin = appInfo?.protocol_origin ?? "http://haread.localhost";

  // Build dynamic @font-face declarations for all imported local fonts
  const customFontsCss = useMemo(() => {
    if (customFonts.length === 0) return "";
    return customFonts
      .map((f) => {
        const url = buildHareadUrl(
          protocolOrigin,
          `font/${encodeURIComponent(f.file_name)}`,
        );
        const fmtHint =
          f.format === "woff2"
            ? "woff2"
            : f.format === "woff"
              ? "woff"
              : f.format === "otf"
                ? "opentype"
                : "truetype";
        const safeName = f.family_name.replace(/['"\\]/g, "");
        return `@font-face { font-family: '${safeName}'; src: url('${url}') format('${fmtHint}'); font-display: swap; }`;
      })
      .join("\n");
  }, [customFonts, protocolOrigin]);

  const themeLabel =
    theme === "obsidian_dark"
      ? "Obsidian Dark"
      : theme === "paper_light"
        ? "Paper Light"
        : "Warm Sepia";

  const handleCreateShelf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShelfName.trim()) return;
    await addShelf(newShelfName);
    setNewShelfName("");
    setCreatingShelf(false);
  };

  const isBookGridRoute =
    activeNav === "all" ||
    activeNav === "recent" ||
    activeNav === "favorites" ||
    activeNav === "trash" ||
    Boolean(activeShelfId);

  return (
    <div
      className="relative flex h-full w-full flex-col select-none"
      style={{ backgroundColor: "var(--hr-bg)", color: "var(--hr-text)" }}
    >
      {/* Dynamic Custom Local Fonts & Global User CSS Injection */}
      {customFontsCss && (
        <style data-haread-custom-fonts="true">{customFontsCss}</style>
      )}
      {settings.custom_app_css && (
        <style data-haread-app-css="true">{settings.custom_app_css}</style>
      )}
      {settings.custom_book_css && (
        <style data-haread-global-book-css="true">
          {settings.custom_book_css}
        </style>
      )}

      {/* Native OS Drag-and-Drop Overlay */}
      {isDraggingFiles && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs"
          style={{ backgroundColor: "rgba(18, 20, 26, 0.72)" }}
        >
          <div
            className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed px-10 py-8 text-center shadow-2xl"
            style={{
              backgroundColor: "var(--hr-surface)",
              borderColor: "var(--hr-accent)",
              color: "var(--hr-text)",
            }}
          >
            <Upload className="h-8 w-8" style={{ color: "var(--hr-accent)" }} />
            <div className="text-sm font-semibold">
              Lepaskan file untuk mengimpor ke LocalVault haread
            </div>
            <div
              className="font-mono-hr text-[11px]"
              style={{ color: "var(--hr-text-muted)" }}
            >
              EPUB • PDF • CBZ / CBT / CB7 • TXT • MD • HTML / MHTML • FB2 • HDZ
            </div>
          </div>
        </div>
      )}

      {/* Top Multi-Tab & Action Bar */}
      <header
        className="flex h-9 shrink-0 items-center justify-between gap-2 border-b px-2"
        style={{
          backgroundColor: "var(--hr-tab-bar)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={toggleSidebar}
            title="Toggle Sidebar (Ctrl+B)"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors hover:opacity-80"
            style={{ color: "var(--hr-text-muted)" }}
          >
            <PanelLeft className="h-3.5 w-3.5" />
          </button>

          {/* Library Tab */}
          <button
            type="button"
            onClick={() => setActiveTab("library")}
            className="flex h-7 shrink-0 items-center gap-1.5 rounded-t border border-b-0 px-3 text-xs font-medium"
            style={{
              backgroundColor:
                activeTabId === "library"
                  ? "var(--hr-active-tab)"
                  : "transparent",
              borderColor:
                activeTabId === "library" ? "var(--hr-border)" : "transparent",
              color:
                activeTabId === "library"
                  ? "var(--hr-text)"
                  : "var(--hr-text-muted)",
            }}
          >
            <BookMarked
              className="h-3.5 w-3.5"
              style={{ color: "var(--hr-accent)" }}
            />
            <span>haread</span>
          </button>

          {/* Open Reader Tabs */}
          {openTabs.map((tab) => {
            const isActive = activeTabId === tab.bookId;
            return (
              <div
                key={tab.bookId}
                className="flex h-7 max-w-44 shrink-0 items-center gap-1.5 rounded-t border border-b-0 px-2.5 text-xs"
                style={{
                  backgroundColor: isActive
                    ? "var(--hr-active-tab)"
                    : "transparent",
                  borderColor: isActive ? "var(--hr-border)" : "transparent",
                  color: isActive ? "var(--hr-text)" : "var(--hr-text-muted)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setActiveTab(tab.bookId)}
                  className="min-w-0 flex-1 truncate text-left"
                  title={tab.session.metadata.title}
                >
                  {tab.session.metadata.title}
                </button>
                <button
                  type="button"
                  onClick={() => void closeBookTab(tab.bookId)}
                  className="rounded p-0.5 hover:opacity-80"
                  style={{ color: "var(--hr-text-faint)" }}
                  title="Tutup Tab"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Center Command Palette Trigger */}
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="hidden h-6 w-64 shrink-0 items-center justify-between rounded border px-2.5 text-xs transition-colors md:flex"
          style={{
            backgroundColor: "var(--hr-surface)",
            borderColor: "var(--hr-border)",
            color: "var(--hr-text-muted)",
          }}
        >
          <span className="flex items-center gap-1.5">
            <Command className="h-3 w-3" />
            <span>Command Palette...</span>
          </span>
          <kbd
            className="font-mono-hr rounded border px-1 text-[10px]"
            style={{ borderColor: "var(--hr-border)" }}
          >
            Ctrl+K
          </kbd>
        </button>

        {/* Right Actions */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={importing}
            onClick={() => void importViaDialog()}
            className="flex h-6 items-center gap-1.5 rounded border px-2 text-[11px] font-medium transition-colors disabled:opacity-50"
            style={{
              backgroundColor: "var(--hr-selected)",
              borderColor: "var(--hr-accent)",
              color: "var(--hr-accent)",
            }}
          >
            <FilePlus2 className="h-3 w-3" />
            <span>{importing ? "Mengimpor..." : "Import Buku"}</span>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            title="Ganti Tema haread"
            className="flex h-6 items-center gap-1.5 rounded border px-2 text-[11px] transition-colors"
            style={{
              backgroundColor: "var(--hr-surface)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-text-muted)",
            }}
          >
            <Palette
              className="h-3 w-3"
              style={{ color: "var(--hr-accent)" }}
            />
            <span className="hidden sm:inline">{themeLabel}</span>
          </button>
        </div>
      </header>

      {/* Active Book Tab OR Library Split Workspace */}
      {activeBookTab ? (
        <ReaderWorkspace
          tab={activeBookTab}
          webSearchUrl={settings.web_search_url}
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          {sidebarOpen && (
            <aside
              className="flex w-56 shrink-0 flex-col border-r"
              style={{
                backgroundColor: "var(--hr-surface)",
                borderColor: "var(--hr-border)",
              }}
            >
              <div className="flex flex-col gap-0.5 p-2">
                <div
                  className="px-2 py-1 text-[10px] font-semibold tracking-wider uppercase"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  Workspace
                </div>
                {NAV_ITEMS.map((item) => {
                  const active = !activeShelfId && activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveNav(item.id)}
                      className="flex items-center justify-between rounded px-2 py-1.5 text-left text-xs transition-colors"
                      style={{
                        backgroundColor: active
                          ? "var(--hr-selected)"
                          : "transparent",
                        color: active ? "var(--hr-accent)" : "var(--hr-text)",
                        fontWeight: active ? 500 : 400,
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          style={{
                            color: active
                              ? "var(--hr-accent)"
                              : "var(--hr-text-muted)",
                          }}
                        >
                          {item.icon}
                        </span>
                        <span>{item.label}</span>
                      </span>
                      {item.id === "trash" && deletedBooks.length > 0 && (
                        <span
                          className="font-mono-hr rounded px-1 text-[10px]"
                          style={{ color: "var(--hr-text-faint)" }}
                        >
                          {deletedBooks.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div
                className="mx-2 my-1 border-t"
                style={{ borderColor: "var(--hr-border-subtle)" }}
              />

              <div className="flex flex-1 flex-col overflow-y-auto p-2">
                <div className="flex items-center justify-between px-2 py-1">
                  <span
                    className="text-[10px] font-semibold tracking-wider uppercase"
                    style={{ color: "var(--hr-text-faint)" }}
                  >
                    Shelves ({shelves.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingShelf((v) => !v)}
                    title="Buat Rak Baru"
                    style={{ color: "var(--hr-text-muted)" }}
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {creatingShelf && (
                  <form
                    onSubmit={(e) => void handleCreateShelf(e)}
                    className="mb-1.5 px-1"
                  >
                    <input
                      autoFocus
                      value={newShelfName}
                      onChange={(e) => setNewShelfName(e.target.value)}
                      placeholder="Nama rak baru..."
                      className="w-full rounded border px-2 py-1 text-xs outline-none"
                      style={{
                        backgroundColor: "var(--hr-bg)",
                        borderColor: "var(--hr-accent)",
                        color: "var(--hr-text)",
                      }}
                    />
                  </form>
                )}

                {shelves.length === 0 ? (
                  <p
                    className="px-2 py-1.5 text-[11px]"
                    style={{ color: "var(--hr-text-faint)" }}
                  >
                    Belum ada rak buku.
                  </p>
                ) : (
                  shelves.map((shelf) => {
                    const active = activeShelfId === shelf.id;
                    return (
                      <div
                        key={shelf.id}
                        className="group flex items-center justify-between rounded px-2 py-1 text-xs"
                        style={{
                          backgroundColor: active
                            ? "var(--hr-selected)"
                            : "transparent",
                          color: active
                            ? "var(--hr-accent)"
                            : "var(--hr-text-muted)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => void selectShelf(shelf.id)}
                          className="min-w-0 flex-1 truncate text-left"
                        >
                          # {shelf.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeShelf(shelf.id)}
                          title="Hapus Rak"
                          className="opacity-0 transition-opacity group-hover:opacity-100"
                          style={{ color: "var(--hr-red)" }}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>
          )}

          {/* Main Library Content */}
          <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
            {isBookGridRoute && (
              <div
                className="flex h-10 shrink-0 items-center justify-between border-b px-4"
                style={{ borderColor: "var(--hr-border)" }}
              >
                <div className="flex items-center gap-2">
                  <Search
                    className="h-3.5 w-3.5"
                    style={{ color: "var(--hr-text-muted)" }}
                  />
                  <input
                    value={searchQuery}
                    onChange={(e) => void setSearchQuery(e.target.value)}
                    placeholder="Cari judul, penulis, ISBN (SQLite FTS5)..."
                    className="w-72 bg-transparent text-xs outline-none"
                    style={{ color: "var(--hr-text)" }}
                  />
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className="rounded p-1.5"
                    style={{
                      backgroundColor:
                        viewMode === "grid"
                          ? "var(--hr-selected)"
                          : "transparent",
                      color:
                        viewMode === "grid"
                          ? "var(--hr-accent)"
                          : "var(--hr-text-muted)",
                    }}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className="rounded p-1.5"
                    style={{
                      backgroundColor:
                        viewMode === "list"
                          ? "var(--hr-selected)"
                          : "transparent",
                      color:
                        viewMode === "list"
                          ? "var(--hr-accent)"
                          : "var(--hr-text-muted)",
                    }}
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {activeNav === "notes" && !activeShelfId ? (
              <NotesWorkspace
                books={books}
                globalTags={settings.note_tags}
                protocolOrigin={protocolOrigin}
                onAddGlobalTag={addGlobalNoteTag}
                onJumpToLocation={(bid, target) =>
                  void openBookAtLocation(bid, target)
                }
                onStatus={(msg) => setStatusMessage(msg)}
              />
            ) : (
              <div className="flex-1 overflow-y-auto p-6">
                {activeNav === "stats" && !activeShelfId ? (
                  <StatsDashboard
                    books={books}
                    dailyGoalMinutes={settings.daily_goal_minutes}
                    onOpenBook={(bid) => void openBookInTab(bid)}
                  />
                ) : activeNav === "sync" && !activeShelfId ? (
                  <div className="mx-auto max-w-3xl space-y-4">
                    <h1 className="text-base font-semibold">
                      haread Cloud & Free-Tier Infrastructure
                    </h1>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {[
                        {
                          title: "Manual Auth (Argon2id + JWT) & PostgreSQL",
                          desc: "Autentikasi mandiri penuh (users, sessions, OTP) + delta sync metadata buku, highlight, bookmark, progres & statistik.",
                          status: "database/ Ready",
                        },
                        {
                          title: "Cloudinary (Cover & Media Storage)",
                          desc: "Upload cover teroptimasi (f_auto, q_auto) menggunakan SHA-256 signed upload dari haread-server tanpa ekspos secret.",
                          status: "Signed Upload Siap",
                        },
                        {
                          title: "Cloudflare R2 (Book Binary Storage)",
                          desc: "Penyimpanan file buku biner gratis 10 GB dengan 0 biaya egress, plus dukungan WebDAV & Local Folder.",
                          status: "R2 Ready",
                        },
                        {
                          title: "Gmail SMTP + Hybrid Moka/Upstash Cache",
                          desc: "OTP email & Send-to-Kindle via Gmail SMTP (lettre), dilindungi rate-limit & cache L1+L2 Upstash Redis.",
                          status: "haread-server Ready",
                        },
                        {
                          title: "BYO AI Free Presets (Rust SSE)",
                          desc: `${aiPresets.length} preset siap pakai: ${aiPresets.map((p) => p.display_name).join(", ")}.`,
                          status: "Presets Aktif",
                        },
                      ].map((card) => (
                        <div
                          key={card.title}
                          className="rounded-md border p-4"
                          style={{
                            backgroundColor: "var(--hr-surface)",
                            borderColor: "var(--hr-border)",
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="text-xs font-semibold">
                              {card.title}
                            </h2>
                            <span
                              className="font-mono-hr rounded px-1.5 py-0.5 text-[10px]"
                              style={{
                                backgroundColor: "var(--hr-selected)",
                                color: "var(--hr-green)",
                              }}
                            >
                              {card.status}
                            </span>
                          </div>
                          <p
                            className="mt-1.5 text-xs leading-relaxed"
                            style={{ color: "var(--hr-text-muted)" }}
                          >
                            {card.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : activeNav === "settings" && !activeShelfId ? (
                  <SettingsPanel
                    theme={theme}
                    settings={settings}
                    appInfo={appInfo}
                    customFonts={customFonts}
                    onSetTheme={setTheme}
                    onUpdateSettings={updateSettings}
                    onRefreshFonts={refreshCustomFonts}
                    onRefreshLibrary={refreshLibrary}
                    onStatus={(msg) => setStatusMessage(msg)}
                  />
                ) : displayedBooks.length === 0 ? (
                  <div className="mx-auto flex max-w-2xl flex-col items-center justify-center py-10 text-center">
                    <div
                      className="mb-4 flex h-12 w-12 items-center justify-center rounded-md border"
                      style={{
                        backgroundColor: "var(--hr-surface)",
                        borderColor: "var(--hr-border)",
                      }}
                    >
                      <Sparkles
                        className="h-5 w-5"
                        style={{ color: "var(--hr-accent)" }}
                      />
                    </div>
                    <h1 className="text-base font-semibold">
                      {activeNav === "trash"
                        ? "Trash Kosong"
                        : "Mulai Membaca dengan haread"}
                    </h1>
                    <p
                      className="mt-1.5 max-w-lg text-xs leading-relaxed"
                      style={{ color: "var(--hr-text-muted)" }}
                    >
                      {activeNav === "trash"
                        ? "Tidak ada buku di dalam Trash."
                        : "Tarik & lepas (Drag & Drop) atau impor buku EPUB, PDF, CBZ/CBT/CB7, TXT, Markdown, HTML/MHTML, atau FB2 ke LocalVault. Semua parser berjalan native di Rust dengan streaming zero-copy haread://."}
                    </p>

                    {activeNav !== "trash" && (
                      <button
                        type="button"
                        onClick={() => void importViaDialog()}
                        className="mt-4 flex items-center gap-2 rounded-md border px-4 py-2 text-xs font-medium transition-colors"
                        style={{
                          backgroundColor: "var(--hr-selected)",
                          borderColor: "var(--hr-accent)",
                          color: "var(--hr-accent)",
                        }}
                      >
                        <FilePlus2 className="h-4 w-4" />
                        <span>Import Buku Pertama (Ctrl+O)</span>
                      </button>
                    )}

                    <div className="mt-6 w-full space-y-2.5 text-left">
                      {SUPPORTED_TIERS.map((group) => (
                        <div
                          key={group.tier}
                          className="rounded-md border p-3"
                          style={{
                            backgroundColor: "var(--hr-surface)",
                            borderColor: "var(--hr-border)",
                          }}
                        >
                          <div
                            className="mb-2 text-[11px] font-semibold"
                            style={{ color: group.color }}
                          >
                            {group.tier}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {group.formats.map((fmt) => (
                              <span
                                key={fmt}
                                className="font-mono-hr rounded border px-1.5 py-0.5 text-[10px]"
                                style={{
                                  backgroundColor: "var(--hr-bg)",
                                  borderColor: "var(--hr-border)",
                                  color: "var(--hr-text-muted)",
                                }}
                              >
                                {fmt}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : viewMode === "list" ? (
                  <div className="mx-auto flex max-w-4xl flex-col gap-2">
                    {displayedBooks.map((book) => (
                      <BookCard
                        key={book.id}
                        book={book}
                        viewMode="list"
                        protocolOrigin={protocolOrigin}
                        progress={progressByBookId[book.id]}
                        shelves={shelves}
                        isTrash={activeNav === "trash"}
                        onOpen={(id) => void openBookInTab(id)}
                        onToggleFavorite={(b) => void toggleFavorite(b)}
                        onTogglePinned={(b) => void togglePinned(b)}
                        onToggleFinished={(id, done) =>
                          void setBookReadStatus(
                            id,
                            done ? "unread" : "finished",
                          )
                        }
                        onExportHdz={(id) => void exportHdzPackage(id)}
                        onMoveToTrash={(id) => void moveToTrash(id)}
                        onRestore={(id) => void restoreFromTrash(id)}
                        onDeletePermanent={(id) => void deletePermanently(id)}
                        onAssignShelf={(sid, bid) =>
                          void addBookToShelf(sid, bid)
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                    {displayedBooks.map((book) => (
                      <BookCard
                        key={book.id}
                        book={book}
                        viewMode="grid"
                        protocolOrigin={protocolOrigin}
                        progress={progressByBookId[book.id]}
                        shelves={shelves}
                        isTrash={activeNav === "trash"}
                        onOpen={(id) => void openBookInTab(id)}
                        onToggleFavorite={(b) => void toggleFavorite(b)}
                        onTogglePinned={(b) => void togglePinned(b)}
                        onToggleFinished={(id, done) =>
                          void setBookReadStatus(
                            id,
                            done ? "unread" : "finished",
                          )
                        }
                        onExportHdz={(id) => void exportHdzPackage(id)}
                        onMoveToTrash={(id) => void moveToTrash(id)}
                        onRestore={(id) => void restoreFromTrash(id)}
                        onDeletePermanent={(id) => void deletePermanently(id)}
                        onAssignShelf={(sid, bid) =>
                          void addBookToShelf(sid, bid)
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      )}

      {/* Bottom Slim Status Bar */}
      <footer
        className="font-mono-hr flex h-6 shrink-0 items-center justify-between border-t px-3 text-[11px]"
        style={{
          backgroundColor: "var(--hr-tab-bar)",
          borderColor: "var(--hr-border)",
          color: "var(--hr-text-muted)",
        }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex shrink-0 items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--hr-green)" }}
            />
            <span>Local SQLite FTS5</span>
          </span>
          <span className="shrink-0">Books: {books.length}</span>
          {statusMessage ? (
            <span className="truncate" style={{ color: "var(--hr-accent)" }}>
              {statusMessage}
            </span>
          ) : (
            <span className="hidden truncate sm:inline">
              Vault: {appInfo?.vault_path ?? "..."}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <span>Tabs: {openTabs.length}</span>
          <span style={{ color: "var(--hr-accent)" }}>{themeLabel}</span>
          <span>{appInfo?.platform ?? "desktop"}</span>
        </div>
      </footer>

      {/* .hdz MD5 Collision Conflict Resolution Modal */}
      {activeHdzConflict && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() =>
            !resolvingHdz && setPendingHdzConflicts((prev) => prev.slice(1))
          }
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-lg border shadow-2xl"
            style={{
              backgroundColor: "var(--hr-elevated)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-text)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between border-b px-4 py-3"
              style={{ borderColor: "var(--hr-border)" }}
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                <AlertTriangle
                  className="h-4 w-4"
                  style={{ color: "var(--hr-amber)" }}
                />
                <span>Duplikat Buku Terdeteksi (.hdz)</span>
              </div>
              <button
                type="button"
                disabled={resolvingHdz}
                onClick={() => setPendingHdzConflicts((prev) => prev.slice(1))}
                style={{ color: "var(--hr-text-muted)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2.5 px-4 py-3 text-xs">
              <p style={{ color: "var(--hr-text-muted)" }}>
                Buku{" "}
                <strong style={{ color: "var(--hr-text)" }}>
                  “{activeHdzConflict.book_title}”
                </strong>{" "}
                sudah ada di LocalVault dengan sidik jari MD5 yang sama (
                <span className="font-mono-hr">
                  {activeHdzConflict.existing_book_title ||
                    activeHdzConflict.book_title}
                </span>
                ).
              </p>
              <div
                className="rounded border p-2.5 text-[11px]"
                style={{
                  backgroundColor: "var(--hr-bg)",
                  borderColor: "var(--hr-border-subtle)",
                  color: "var(--hr-text-muted)",
                }}
              >
                Isi paket: <strong>{activeHdzConflict.notes_count}</strong>{" "}
                catatan/sorotan,{" "}
                <strong>{activeHdzConflict.bookmarks_count}</strong> bookmark,{" "}
                <strong>{activeHdzConflict.vocab_count}</strong> kosakata.
              </div>
              <p
                className="text-[11px]"
                style={{ color: "var(--hr-text-faint)" }}
              >
                Pilih <strong>Gabungkan (Merge)</strong> untuk menggabungkan
                anotasi/bookmark/kosakata tanpa duplikasi, atau{" "}
                <strong>Lewati (Skip)</strong> untuk membatalkan impor paket
                ini.
              </p>
            </div>
            <div
              className="flex items-center justify-end gap-2 border-t px-4 py-2.5 text-xs"
              style={{ borderColor: "var(--hr-border)" }}
            >
              <button
                type="button"
                disabled={resolvingHdz}
                onClick={() => void handleResolveHdzConflict("skip")}
                className="rounded border px-3 py-1.5 font-medium disabled:opacity-50"
                style={{
                  backgroundColor: "var(--hr-surface)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text-muted)",
                }}
              >
                Lewati (Skip)
              </button>
              <button
                type="button"
                disabled={resolvingHdz}
                onClick={() => void handleResolveHdzConflict("merge")}
                className="rounded border px-3 py-1.5 font-medium disabled:opacity-50"
                style={{
                  backgroundColor: "var(--hr-selected)",
                  borderColor: "var(--hr-accent)",
                  color: "var(--hr-accent)",
                }}
              >
                {resolvingHdz ? "Menggabungkan..." : "Gabungkan (Merge)"}
              </button>
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        onRequestImportHdz={() => void handlePickAndImportHdz()}
      />
    </div>
  );
}
export default App;
