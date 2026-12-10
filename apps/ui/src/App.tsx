import { useEffect } from "react";
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Clock,
  Cloud,
  Command,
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
} from "lucide-react";
import { CommandPalette } from "./components/command/CommandPalette";
import { type NavSection, useHareadStore } from "./store/useHareadStore";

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
    tier: "Tier 1 (Phase 1 MVP)",
    formats: [
      "EPUB",
      "PDF",
      "CBZ",
      "CBR",
      "CBT",
      "CB7",
      "TXT",
      "MD",
      "HTML",
      "FB2",
    ],
    color: "var(--hr-accent)",
  },
  {
    tier: "Tier 2 (Extended)",
    formats: ["MOBI", "AZW3", "DOCX", "RTF", "UMD", "CHM", "XPS", "DJVU"],
    color: "var(--hr-amber)",
  },
  {
    tier: "Tier 3 (Advanced + OCR)",
    formats: ["DOC", "OFD", "PPTX", "PDF Reflow", "Local OCR"],
    color: "var(--hr-purple)",
  },
];

export function App() {
  const {
    theme,
    activeNav,
    sidebarOpen,
    viewMode,
    searchQuery,
    appInfo,
    books,
    shelves,
    aiPresets,
    bootstrap,
    cycleTheme,
    setActiveNav,
    toggleSidebar,
    setViewMode,
    setCommandPaletteOpen,
    setSearchQuery,
  } = useHareadStore();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const themeLabel =
    theme === "obsidian_dark"
      ? "Obsidian Dark"
      : theme === "paper_light"
        ? "Paper Light"
        : "Warm Sepia";

  return (
    <div
      className="flex h-full w-full flex-col select-none"
      style={{ backgroundColor: "var(--hr-bg)", color: "var(--hr-text)" }}
    >
      {/* Top Tab & Action Bar */}
      <header
        className="flex h-9 shrink-0 items-center justify-between border-b px-2"
        style={{
          backgroundColor: "var(--hr-tab-bar)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleSidebar}
            title="Toggle Sidebar (Ctrl+B)"
            className="flex h-6 w-6 items-center justify-center rounded transition-colors hover:opacity-80"
            style={{ color: "var(--hr-text-muted)" }}
          >
            <PanelLeft className="h-3.5 w-3.5" />
          </button>

          <div
            className="flex h-7 items-center gap-2 rounded-t border border-b-0 px-3 text-xs font-medium"
            style={{
              backgroundColor: "var(--hr-active-tab)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-text)",
            }}
          >
            <BookMarked
              className="h-3.5 w-3.5"
              style={{ color: "var(--hr-accent)" }}
            />
            <span>haread — Library</span>
            <span
              className="font-mono-hr rounded px-1 text-[10px]"
              style={{
                backgroundColor: "var(--hr-selected)",
                color: "var(--hr-accent)",
              }}
            >
              v{appInfo?.version ?? "0.1.0"}
            </span>
          </div>
        </div>

        {/* Center Command Palette Trigger */}
        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="flex h-6 w-80 items-center justify-between rounded border px-2.5 text-xs transition-colors"
          style={{
            backgroundColor: "var(--hr-surface)",
            borderColor: "var(--hr-border)",
            color: "var(--hr-text-muted)",
          }}
        >
          <span className="flex items-center gap-1.5">
            <Command className="h-3 w-3" />
            <span>Command Palette & Quick Jump...</span>
          </span>
          <kbd
            className="font-mono-hr rounded border px-1 text-[10px]"
            style={{ borderColor: "var(--hr-border)" }}
          >
            Ctrl+K
          </kbd>
        </button>

        {/* Right Theme Switcher */}
        <div className="flex items-center gap-1.5">
          <button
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
            <span>{themeLabel}</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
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
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveNav(item.id)}
                    className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--hr-selected)"
                        : "transparent",
                      color: active ? "var(--hr-accent)" : "var(--hr-text)",
                      fontWeight: active ? 500 : 400,
                    }}
                  >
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
                <FolderPlus
                  className="h-3.5 w-3.5 cursor-pointer"
                  style={{ color: "var(--hr-text-muted)" }}
                />
              </div>
              {shelves.length === 0 ? (
                <p
                  className="px-2 py-1.5 text-[11px]"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  Belum ada rak buku.
                </p>
              ) : (
                shelves.map((shelf) => (
                  <div
                    key={shelf.id}
                    className="rounded px-2 py-1 text-xs"
                    style={{ color: "var(--hr-text-muted)" }}
                  >
                    # {shelf.name}
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        {/* Main Content Area */}
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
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
                onClick={() => setViewMode("grid")}
                className="rounded p-1.5"
                style={{
                  backgroundColor:
                    viewMode === "grid" ? "var(--hr-selected)" : "transparent",
                  color:
                    viewMode === "grid"
                      ? "var(--hr-accent)"
                      : "var(--hr-text-muted)",
                }}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setViewMode("list")}
                className="rounded p-1.5"
                style={{
                  backgroundColor:
                    viewMode === "list" ? "var(--hr-selected)" : "transparent",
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

          <div className="flex-1 overflow-y-auto p-6">
            {activeNav === "sync" ? (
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
                      desc: "Upload cover teroptimasi (f_auto, q_auto) menggunakan SHA-1 signed upload dari haread-server tanpa ekspos secret.",
                      status: "Signed Upload Siap",
                    },
                    {
                      title: "Cloudflare R2 (Book Binary Storage)",
                      desc: "Penyimpanan file buku biner gratis 10 GB dengan 0 biaya egress, plus dukungan WebDAV & Local Folder.",
                      status: "R2 Ready",
                    },
                    {
                      title: "Gmail SMTP + Upstash Redis",
                      desc: "OTP email & Send-to-Kindle via Gmail SMTP (lettre), dilindungi rate-limit & cache metadata 7 hari di Upstash Redis.",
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
                        <h2 className="text-xs font-semibold">{card.title}</h2>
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
            ) : books.length === 0 ? (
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
                  haread — Rust E-Book Reader
                </h1>
                <p
                  className="mt-1.5 max-w-lg text-xs leading-relaxed"
                  style={{ color: "var(--hr-text-muted)" }}
                >
                  Engine lokal SQLite FTS5, protokol streaming{" "}
                  <code className="font-mono-hr">haread://</code>, Manual Auth +
                  PostgreSQL, Cloudinary, Cloudflare R2, Gmail SMTP, dan Upstash
                  Redis telah siap. Di <strong>Phase 1</strong>, fitur import &
                  pembacaan buku Tier 1 akan langsung aktif di sini.
                </p>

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
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {books.map((book) => (
                  <div
                    key={book.id}
                    className="rounded-md border p-3 transition-colors"
                    style={{
                      backgroundColor: "var(--hr-surface)",
                      borderColor: "var(--hr-border)",
                    }}
                  >
                    <div className="truncate text-xs font-semibold">
                      {book.title}
                    </div>
                    <div
                      className="mt-0.5 truncate text-[11px]"
                      style={{ color: "var(--hr-text-muted)" }}
                    >
                      {book.author || "Unknown Author"}
                    </div>
                    <span
                      className="font-mono-hr mt-2 inline-block rounded px-1.5 py-0.5 text-[10px] uppercase"
                      style={{
                        backgroundColor: "var(--hr-selected)",
                        color: "var(--hr-accent)",
                      }}
                    >
                      {book.format}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Bottom Slim Status Bar */}
      <footer
        className="font-mono-hr flex h-6 shrink-0 items-center justify-between border-t px-3 text-[11px]"
        style={{
          backgroundColor: "var(--hr-tab-bar)",
          borderColor: "var(--hr-border)",
          color: "var(--hr-text-muted)",
        }}
      >
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--hr-green)" }}
            />
            <span>Local SQLite FTS5</span>
          </span>
          <span>Books: {books.length}</span>
          <span className="hidden truncate sm:inline">
            Vault: {appInfo?.vault_path ?? "..."}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span>Sync: Offline-First</span>
          <span style={{ color: "var(--hr-accent)" }}>{themeLabel}</span>
          <span>{appInfo?.platform ?? "desktop"}</span>
        </div>
      </footer>

      <CommandPalette />
    </div>
  );
}
export default App;
