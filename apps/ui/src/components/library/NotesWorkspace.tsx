import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Bookmark as BookmarkIcon,
  Copy,
  Download,
  ExternalLink,
  Highlighter,
  Image as ImageIcon,
  MessageSquare,
  Palette,
  Search,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import {
  type Book,
  type Bookmark,
  type HighlightStyle,
  type Note,
  type NoteFilter,
  buildHareadUrl,
  deleteBookmark,
  deleteNote,
  exportAnnotations,
  listBookmarks,
  listNoteTags,
  listNotes,
  pickAndImportAnnotations,
  upsertNote,
} from "../../lib/tauri";
import { NoteEditorDrawer } from "../reader/NoteEditorDrawer";
import { type QuoteCardData, QuoteCardModal } from "./QuoteCardModal";

interface NotesWorkspaceProps {
  books: Book[];
  protocolOrigin?: string;
  globalTags: string[];
  onAddGlobalTag: (tag: string) => void;
  onJumpToLocation: (
    bookId: string,
    target: {
      chapterIndex: number;
      page?: number;
      noteId?: string;
      xpath?: string | null;
    },
  ) => void;
  onStatus: (msg: string) => void;
}

type HubTab = "all" | "notes" | "highlights" | "bookmarks";

const COLOR_FILTER_SWATCHES = [
  "#FEF3CD",
  "#D4EDDA",
  "#D1ECF1",
  "#F8D7DA",
  "#E2D9F3",
  "#E5C07B",
  "#2EFF2E",
  "#74ADE8",
  "#E06C75",
];

function formatNoteAsMarkdown(note: Note, book?: Book): string {
  const lines: string[] = [];
  if (note.quote_text.trim()) {
    lines.push(`> ${note.quote_text.trim().replace(/\n/g, "\n> ")}`);
    lines.push("");
  }
  if (note.note_content.trim()) {
    lines.push(note.note_content.trim());
    lines.push("");
  }
  const meta = [
    book?.title ?? "Buku",
    note.chapter_title || undefined,
    `${note.percentage.toFixed(1)}%`,
  ].filter(Boolean);
  lines.push(`— *${meta.join(" · ")}*`);
  if (note.tags.length > 0) {
    lines.push(note.tags.map((t) => `#${t}`).join(" "));
  }
  return lines.join("\n");
}

export function NotesWorkspace({
  books,
  protocolOrigin = "http://haread.localhost",
  globalTags,
  onAddGlobalTag,
  onJumpToLocation,
  onStatus,
}: NotesWorkspaceProps) {
  const [tab, setTab] = useState<HubTab>("all");
  const [selectedBookId, setSelectedBookId] = useState<string>("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [selectedStyle, setSelectedStyle] = useState<HighlightStyle | "">("");
  const [selectedColor, setSelectedColor] = useState<string>("");
  const [sortBy, setSortBy] =
    useState<NonNullable<NoteFilter["sort_by"]>>("date_desc");
  const [query, setQuery] = useState("");

  const [allMatchingNotes, setAllMatchingNotes] = useState<Note[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [discoveredTags, setDiscoveredTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [quoteCard, setQuoteCard] = useState<QuoteCardData | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<
    "md" | "csv" | "json" | "txt" | "html" | "pdf"
  >("md");
  const [bundleZip, setBundleZip] = useState(false);

  const booksById = useMemo(() => {
    const map: Record<string, Book> = {};
    for (const b of books) map[b.id] = b;
    return map;
  }, [books]);

  const allTags = useMemo(
    () => Array.from(new Set([...globalTags, ...discoveredTags])).sort(),
    [globalTags, discoveredTags],
  );

  // Fetch all notes matching search/book/tags/style/color so tab counters (Semua/Catatan/Sorotan) are always exact!
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [fetchedNotes, fetchedBookmarks, tags] = await Promise.all([
        listNotes({
          book_id: selectedBookId || null,
          kind: "all",
          tags: selectedTags,
          highlight_style: selectedStyle || null,
          color_hex: selectedColor || null,
          query: query.trim() || null,
          sort_by: sortBy,
        }),
        listBookmarks(selectedBookId || null),
        listNoteTags(),
      ]);
      setAllMatchingNotes(fetchedNotes);
      setBookmarks(fetchedBookmarks);
      setDiscoveredTags(tags);
    } finally {
      setLoading(false);
    }
  }, [
    query,
    selectedBookId,
    selectedColor,
    selectedStyle,
    selectedTags,
    sortBy,
  ]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadData(), 160);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const notesWithContent = useMemo(
    () => allMatchingNotes.filter((n) => n.note_content.trim().length > 0),
    [allMatchingNotes],
  );
  const highlightsOnly = useMemo(
    () => allMatchingNotes.filter((n) => n.note_content.trim().length === 0),
    [allMatchingNotes],
  );
  const visibleNotes = useMemo(() => {
    if (tab === "notes") return notesWithContent;
    if (tab === "highlights") return highlightsOnly;
    return allMatchingNotes;
  }, [allMatchingNotes, highlightsOnly, notesWithContent, tab]);

  const colorOptions = useMemo(() => {
    const set = new Set<string>(
      COLOR_FILTER_SWATCHES.map((c) => c.toUpperCase()),
    );
    for (const n of allMatchingNotes) {
      if (n.color_hex) set.add(n.color_hex.toUpperCase());
    }
    return Array.from(set);
  }, [allMatchingNotes]);

  const filteredBookmarks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookmarks.filter((bm) => {
      if (!q) return true;
      return (
        bm.label.toLowerCase().includes(q) ||
        bm.chapter_title.toLowerCase().includes(q) ||
        (booksById[bm.book_id]?.title.toLowerCase().includes(q) ?? false)
      );
    });
  }, [bookmarks, booksById, query]);

  const resolveCoverUrl = (book?: Book): string | null => {
    if (!book?.cover_hash) return null;
    return buildHareadUrl(protocolOrigin, `cover/${book.id}`);
  };

  const handleSaveNote = async (updated: Note) => {
    await upsertNote(updated);
    onStatus("Catatan berhasil diperbarui.");
    await loadData();
  };

  const handleDeleteNote = async (noteId: string) => {
    await deleteNote(noteId);
    onStatus("Catatan dihapus.");
    await loadData();
  };

  const handleDeleteBookmark = async (bookmarkId: string) => {
    await deleteBookmark(bookmarkId);
    onStatus("Bookmark dihapus.");
    await loadData();
  };

  const handleExport = async () => {
    const count = await exportAnnotations(
      exportFormat,
      selectedBookId || null,
      bundleZip,
    );
    setExportOpen(false);
    if (count !== null) {
      onStatus(
        `${count} catatan diekspor sebagai ${bundleZip ? "ZIP" : exportFormat.toUpperCase()}.`,
      );
    }
  };

  const handleImport = async () => {
    const report = await pickAndImportAnnotations();
    if (!report) return;
    onStatus(
      `Impor selesai: ${report.imported_notes} catatan masuk, ${report.skipped_duplicates} duplikat dilewati.`,
    );
    await loadData();
  };

  const toggleTagFilter = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Filter & Export Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 text-xs"
          style={{
            backgroundColor: "var(--hr-surface)",
            borderColor: "var(--hr-border)",
          }}
        >
          <div className="flex items-center gap-1">
            {(
              [
                {
                  id: "all",
                  label: `Semua (${allMatchingNotes.length})`,
                  icon: <Highlighter className="h-3.5 w-3.5" />,
                },
                {
                  id: "notes",
                  label: `Catatan (${notesWithContent.length})`,
                  icon: <MessageSquare className="h-3.5 w-3.5" />,
                },
                {
                  id: "highlights",
                  label: `Sorotan (${highlightsOnly.length})`,
                  icon: <Highlighter className="h-3.5 w-3.5" />,
                },
                {
                  id: "bookmarks",
                  label: `Bookmark (${filteredBookmarks.length})`,
                  icon: <BookmarkIcon className="h-3.5 w-3.5" />,
                },
              ] as { id: HubTab; label: string; icon: React.ReactNode }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor:
                    tab === t.id ? "var(--hr-selected)" : "var(--hr-bg)",
                  borderColor:
                    tab === t.id ? "var(--hr-accent)" : "var(--hr-border)",
                  color:
                    tab === t.id ? "var(--hr-accent)" : "var(--hr-text-muted)",
                }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleImport()}
              className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px]"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
                color: "var(--hr-text)",
              }}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Impor JSON/CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: "var(--hr-selected)",
                borderColor: "var(--hr-accent)",
                color: "var(--hr-accent)",
              }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Ekspor 6 Format</span>
            </button>
          </div>
        </div>

        {/* Inline Export Format Panel */}
        {exportOpen && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--hr-elevated)",
              borderColor: "var(--hr-border)",
            }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span style={{ color: "var(--hr-text-muted)" }}>Format:</span>
              {(["md", "pdf", "html", "json", "csv", "txt"] as const).map(
                (fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setExportFormat(fmt)}
                    className="font-mono-hr rounded border px-2 py-0.5 text-[11px] uppercase"
                    style={{
                      backgroundColor:
                        exportFormat === fmt
                          ? "var(--hr-selected)"
                          : "var(--hr-bg)",
                      borderColor:
                        exportFormat === fmt
                          ? "var(--hr-accent)"
                          : "var(--hr-border)",
                      color:
                        exportFormat === fmt
                          ? "var(--hr-accent)"
                          : "var(--hr-text-muted)",
                    }}
                  >
                    {fmt}
                  </button>
                ),
              )}
              {!selectedBookId && (
                <label className="ml-2 flex cursor-pointer items-center gap-1 text-[11px]">
                  <input
                    type="checkbox"
                    checked={bundleZip}
                    onChange={(e) => setBundleZip(e.target.checked)}
                    className="accent-[var(--hr-accent)]"
                  />
                  <span>Bundel ZIP per Buku</span>
                </label>
              )}
            </div>
            <button
              type="button"
              onClick={() => void handleExport()}
              className="rounded border px-3 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: "var(--hr-selected)",
                borderColor: "var(--hr-accent)",
                color: "var(--hr-accent)",
              }}
            >
              Simpan Sekarang
            </button>
          </div>
        )}

        {/* Filter Controls */}
        <div
          className="flex flex-wrap items-center gap-2 border-b px-5 py-2.5 text-xs"
          style={{ borderColor: "var(--hr-border-subtle)" }}
        >
          <div
            className="flex min-w-52 flex-1 items-center gap-1.5 rounded border px-2 py-1"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
            }}
          >
            <Search
              className="h-3.5 w-3.5"
              style={{ color: "var(--hr-text-faint)" }}
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kutipan, catatan, bab (FTS5)..."
              className="w-full bg-transparent text-xs outline-none"
              style={{ color: "var(--hr-text)" }}
            />
          </div>

          <select
            value={selectedBookId}
            onChange={(e) => setSelectedBookId(e.target.value)}
            className="max-w-56 rounded border px-2 py-1 text-xs outline-none"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-text)",
            }}
          >
            <option value="">Semua Buku ({books.length})</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>

          {tab !== "bookmarks" && (
            <>
              <select
                value={selectedStyle}
                onChange={(e) =>
                  setSelectedStyle(e.target.value as HighlightStyle | "")
                }
                className="rounded border px-2 py-1 text-xs outline-none"
                style={{
                  backgroundColor: "var(--hr-bg)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text)",
                }}
              >
                <option value="">Semua Gaya</option>
                <option value="background">Sorotan</option>
                <option value="underline">Garis Bawah</option>
                <option value="wavy">Gelombang</option>
                <option value="strikethrough">Coret</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(
                    e.target.value as NonNullable<NoteFilter["sort_by"]>,
                  )
                }
                className="rounded border px-2 py-1 text-xs outline-none"
                style={{
                  backgroundColor: "var(--hr-bg)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text)",
                }}
              >
                <option value="date_desc">Terbaru</option>
                <option value="date_asc">Terlama</option>
                <option value="progress_asc">Urutan Bab (Awal→Akhir)</option>
                <option value="progress_desc">Urutan Bab (Akhir→Awal)</option>
              </select>
            </>
          )}
        </div>

        {/* Color Swatch + Multi-Tag AND Filter Row */}
        {tab !== "bookmarks" && (
          <div
            className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b px-5 py-2 text-[11px]"
            style={{ borderColor: "var(--hr-border-subtle)" }}
          >
            {/* Highlight Color Swatch Filter */}
            <div className="flex items-center gap-1.5">
              <Palette
                className="h-3 w-3"
                style={{ color: "var(--hr-text-faint)" }}
              />
              {colorOptions.slice(0, 10).map((hex) => {
                const active =
                  selectedColor.toUpperCase() === hex.toUpperCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    title={`Filter warna ${hex}`}
                    onClick={() => setSelectedColor(active ? "" : hex)}
                    className="h-4 w-4 rounded-full border transition-transform hover:scale-110"
                    style={{
                      backgroundColor: hex,
                      borderColor: active
                        ? "var(--hr-accent)"
                        : "rgba(128,128,128,0.45)",
                      boxShadow: active ? "0 0 0 2px var(--hr-accent)" : "none",
                    }}
                  />
                );
              })}
              {selectedColor && (
                <button
                  type="button"
                  onClick={() => setSelectedColor("")}
                  className="ml-0.5 text-[10px] underline"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  Reset Warna
                </button>
              )}
            </div>

            {/* Multi-Tag AND Filter */}
            {allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Tag
                  className="h-3 w-3"
                  style={{ color: "var(--hr-text-faint)" }}
                />
                {allTags.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTagFilter(tag)}
                      className="rounded-full border px-2 py-0.5 text-[10px]"
                      style={{
                        backgroundColor: active
                          ? "var(--hr-selected)"
                          : "var(--hr-bg)",
                        borderColor: active
                          ? "var(--hr-accent)"
                          : "var(--hr-border)",
                        color: active
                          ? "var(--hr-accent)"
                          : "var(--hr-text-muted)",
                      }}
                    >
                      #{tag}
                    </button>
                  );
                })}
                {selectedTags.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedTags([])}
                    className="ml-1 text-[10px] underline"
                    style={{ color: "var(--hr-text-faint)" }}
                  >
                    Reset Tag
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* List Area */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div
              className="py-10 text-center text-xs"
              style={{ color: "var(--hr-text-muted)" }}
            >
              Memuat pengetahuan lokal...
            </div>
          ) : tab === "bookmarks" ? (
            filteredBookmarks.length === 0 ? (
              <div
                className="py-12 text-center text-xs"
                style={{ color: "var(--hr-text-faint)" }}
              >
                Belum ada bookmark yang tersimpan.
              </div>
            ) : (
              <div className="mx-auto flex max-w-4xl flex-col gap-2">
                {filteredBookmarks.map((bm) => {
                  const book = booksById[bm.book_id];
                  return (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between gap-3 rounded-md border p-3 text-xs"
                      style={{
                        backgroundColor: "var(--hr-surface)",
                        borderColor: "var(--hr-border)",
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <BookmarkIcon
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: "var(--hr-amber)" }}
                          />
                          <span className="truncate font-semibold">
                            {bm.label || bm.chapter_title}
                          </span>
                        </div>
                        <div
                          className="mt-1 truncate text-[11px]"
                          style={{ color: "var(--hr-text-muted)" }}
                        >
                          {book?.title ?? "Buku"} • {bm.chapter_title} •{" "}
                          {bm.percentage.toFixed(1)}%
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToLocation(bm.book_id, {
                              chapterIndex: bm.chapter_index,
                              page: bm.page,
                              xpath: bm.xpath,
                            })
                          }
                          className="flex items-center gap-1 rounded border px-2 py-1 text-[11px]"
                          style={{
                            backgroundColor: "var(--hr-selected)",
                            borderColor: "var(--hr-accent)",
                            color: "var(--hr-accent)",
                          }}
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Buka</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBookmark(bm.id)}
                          className="rounded border p-1"
                          style={{
                            borderColor: "var(--hr-border)",
                            color: "var(--hr-red)",
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : visibleNotes.length === 0 ? (
            <div
              className="py-12 text-center text-xs"
              style={{ color: "var(--hr-text-faint)" }}
            >
              Belum ada sorotan atau catatan yang cocok dengan filter ini.
            </div>
          ) : (
            <div className="mx-auto grid max-w-5xl grid-cols-1 gap-3 md:grid-cols-2">
              {visibleNotes.map((note) => {
                const book = booksById[note.book_id];
                return (
                  <div
                    key={note.id}
                    className="flex flex-col justify-between rounded-md border p-3.5 text-xs transition-colors"
                    style={{
                      backgroundColor: "var(--hr-surface)",
                      borderColor:
                        editingNote?.id === note.id
                          ? "var(--hr-accent)"
                          : "var(--hr-border)",
                    }}
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2 text-[10px]">
                        <span
                          className="flex min-w-0 items-center gap-1 truncate font-semibold"
                          style={{ color: "var(--hr-accent)" }}
                        >
                          <BookOpen className="h-3 w-3 shrink-0" />
                          <span className="truncate">
                            {book?.title ?? "Buku"}
                          </span>
                        </span>
                        <span
                          className="font-mono-hr shrink-0"
                          style={{ color: "var(--hr-text-faint)" }}
                        >
                          {note.percentage.toFixed(1)}%
                        </span>
                      </div>

                      <blockquote
                        className="rounded border-l-3 px-2.5 py-1.5 text-xs leading-relaxed"
                        style={{
                          backgroundColor: "var(--hr-bg)",
                          borderLeftColor: note.color_hex,
                        }}
                      >
                        “{note.quote_text}”
                      </blockquote>

                      {note.note_content.trim() && (
                        <p
                          className="mt-2 line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed"
                          style={{ color: "var(--hr-text)" }}
                        >
                          {note.note_content}
                        </p>
                      )}

                      {note.tags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {note.tags.map((t) => (
                            <span
                              key={t}
                              className="rounded-full border px-1.5 py-0.5 text-[10px]"
                              style={{
                                borderColor: "var(--hr-border)",
                                color: "var(--hr-text-muted)",
                              }}
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div
                      className="mt-3 flex items-center justify-between border-t pt-2 text-[10px]"
                      style={{ borderColor: "var(--hr-border-subtle)" }}
                    >
                      <span
                        className="truncate"
                        style={{ color: "var(--hr-text-faint)" }}
                      >
                        {note.chapter_title}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(
                              formatNoteAsMarkdown(note, book),
                            );
                            onStatus("Catatan disalin sebagai Markdown.");
                          }}
                          title="Salin sebagai Markdown"
                          className="rounded border p-1 hover:opacity-80"
                          style={{
                            borderColor: "var(--hr-border)",
                            color: "var(--hr-text-muted)",
                          }}
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingNote(note)}
                          className="rounded border px-2 py-0.5 hover:opacity-80"
                          style={{
                            borderColor: "var(--hr-border)",
                            color: "var(--hr-text)",
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setQuoteCard({
                              quote: note.quote_text,
                              noteContent: note.note_content,
                              bookTitle: book?.title ?? "Buku",
                              bookAuthor: book?.author ?? "",
                              chapterTitle: note.chapter_title,
                              percentage: note.percentage,
                              coverUrl: resolveCoverUrl(book),
                            })
                          }
                          title="Kartu Kutipan"
                          className="rounded border p-1 hover:opacity-80"
                          style={{
                            borderColor: "var(--hr-border)",
                            color: "var(--hr-text-muted)",
                          }}
                        >
                          <ImageIcon className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToLocation(note.book_id, {
                              chapterIndex: note.chapter_index,
                              noteId: note.id,
                            })
                          }
                          title="Buka di Buku"
                          className="flex items-center gap-0.5 rounded border px-1.5 py-0.5"
                          style={{
                            backgroundColor: "var(--hr-selected)",
                            borderColor: "var(--hr-accent)",
                            color: "var(--hr-accent)",
                          }}
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Buka</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Inline Right Note Editor Drawer */}
      {editingNote && (
        <NoteEditorDrawer
          note={editingNote}
          availableTags={allTags}
          onSave={handleSaveNote}
          onDelete={handleDeleteNote}
          onAddGlobalTag={onAddGlobalTag}
          onOpenQuoteCard={(n) => {
            const book = booksById[n.book_id];
            setQuoteCard({
              quote: n.quote_text,
              noteContent: n.note_content,
              bookTitle: book?.title ?? "Buku",
              bookAuthor: book?.author ?? "",
              chapterTitle: n.chapter_title,
              percentage: n.percentage,
              coverUrl: resolveCoverUrl(book),
            });
          }}
          onClose={() => setEditingNote(null)}
        />
      )}

      {quoteCard && (
        <QuoteCardModal
          data={quoteCard}
          onClose={() => setQuoteCard(null)}
          onStatus={onStatus}
        />
      )}
    </div>
  );
}
