import { useEffect, useRef, useState } from "react";
import {
  Copy,
  Eye,
  Highlighter,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Plus,
  Save,
  Strikethrough,
  Tag,
  Trash2,
  Underline,
  Waves,
  X,
} from "lucide-react";
import { HIGHLIGHT_PALETTES } from "../../lib/highlightEngine";
import {
  type HighlightStyle,
  type Note,
  type NoteContentFormat,
  renderNotePreview,
} from "../../lib/tauri";

const DRAWER_WIDTH_STORAGE_KEY = "haread_note_drawer_width";

interface NoteEditorDrawerProps {
  note: Note;
  availableTags: string[];
  onSave: (updated: Note) => Promise<void> | void;
  onDelete?: (noteId: string) => Promise<void> | void;
  onAddGlobalTag?: (tag: string) => void;
  onOpenQuoteCard?: (note: Note) => void;
  onClose: () => void;
}

const STYLE_BUTTONS: {
  id: HighlightStyle;
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "background",
    label: "Sorotan",
    icon: <Highlighter className="h-3.5 w-3.5" />,
  },
  {
    id: "underline",
    label: "Garis Bawah",
    icon: <Underline className="h-3.5 w-3.5" />,
  },
  { id: "wavy", label: "Gelombang", icon: <Waves className="h-3.5 w-3.5" /> },
  {
    id: "strikethrough",
    label: "Coret",
    icon: <Strikethrough className="h-3.5 w-3.5" />,
  },
];

export function NoteEditorDrawer({
  note,
  availableTags,
  onSave,
  onDelete,
  onAddGlobalTag,
  onOpenQuoteCard,
  onClose,
}: NoteEditorDrawerProps) {
  const [content, setContent] = useState(note.note_content);
  const [format, setFormat] = useState<NoteContentFormat>(
    note.content_format === "ink_svg" ? "text" : note.content_format,
  );
  const [style, setStyle] = useState<HighlightStyle>(note.highlight_style);
  const [colorHex, setColorHex] = useState(note.color_hex || "#FEF3CD");
  const [tags, setTags] = useState<string[]>(note.tags ?? []);
  const [newTag, setNewTag] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [saving, setSaving] = useState(false);
  const [floating, setFloating] = useState(false);
  const [widthPx, setWidthPx] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(DRAWER_WIDTH_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= 280 && saved <= 640) return saved;
    } catch {
      // ignore
    }
    return 336;
  });
  const resizingRef = useRef(false);

  useEffect(() => {
    setContent(note.note_content);
    setFormat(note.content_format === "ink_svg" ? "text" : note.content_format);
    setStyle(note.highlight_style);
    setColorHex(note.color_hex || "#FEF3CD");
    setTags(note.tags ?? []);
    setPreviewMode(false);
  }, [note]);

  // Drag-resize left edge (persisted to localStorage)
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!resizingRef.current) return;
      const next = Math.max(280, Math.min(640, window.innerWidth - e.clientX));
      setWidthPx(next);
    };
    const onUp = () => {
      if (!resizingRef.current) return;
      resizingRef.current = false;
      try {
        localStorage.setItem(DRAWER_WIDTH_STORAGE_KEY, String(widthPx));
      } catch {
        // ignore
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [widthPx]);

  // Live Rust sanitized Markdown/HTML preview via pulldown-cmark + ammonia
  useEffect(() => {
    if (!previewMode) return;
    let cancelled = false;
    void renderNotePreview(content, format).then((html) => {
      if (!cancelled) setPreviewHtml(html);
    });
    return () => {
      cancelled = true;
    };
  }, [content, format, previewMode]);

  const allTagOptions = Array.from(new Set([...availableTags, ...tags])).sort();

  const toggleTag = (tag: string) => {
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleAddNewTag = () => {
    const clean = newTag.trim();
    if (!clean) return;
    if (!tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    onAddGlobalTag?.(clean);
    setNewTag("");
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onSave({
        ...note,
        note_content: content,
        content_format: format,
        highlight_style: style,
        color_hex: colorHex,
        tags,
        updated_at: new Date().toISOString(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // IME-safe & repeat-safe Ctrl/Cmd + Enter save shortcut
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key === "Enter" &&
      !e.repeat &&
      !e.nativeEvent.isComposing
    ) {
      e.preventDefault();
      void handleSave();
    }
  };

  return (
    <aside
      className={
        floating
          ? "fixed right-6 top-16 bottom-12 z-40 flex flex-col rounded-lg border text-xs shadow-2xl"
          : "relative flex shrink-0 flex-col border-l text-xs shadow-xl"
      }
      style={{
        width: `${widthPx}px`,
        backgroundColor: "var(--hr-surface)",
        borderColor: "var(--hr-border)",
        boxShadow: floating ? "var(--hr-shadow)" : undefined,
      }}
    >
      {/* Left-edge drag resize handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        title="Seret untuk mengubah lebar editor catatan"
        onPointerDown={(e) => {
          e.preventDefault();
          resizingRef.current = true;
        }}
        className="absolute bottom-0 left-0 top-0 z-10 w-1.5 cursor-ew-resize hover:bg-[var(--hr-accent)]/40"
      />

      {/* Header */}
      <div
        className="flex h-10 shrink-0 items-center justify-between border-b px-3"
        style={{ borderColor: "var(--hr-border)" }}
      >
        <span className="font-semibold">Editor Catatan & Sorotan</span>
        <div className="flex items-center gap-1">
          {onOpenQuoteCard && (
            <button
              type="button"
              onClick={() =>
                onOpenQuoteCard({
                  ...note,
                  note_content: content,
                  highlight_style: style,
                  color_hex: colorHex,
                  tags,
                })
              }
              title="Buat Kartu Kutipan"
              className="rounded p-1 hover:opacity-80"
              style={{ color: "var(--hr-text-muted)" }}
            >
              <ImageIcon className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setFloating((v) => !v)}
            title={floating ? "Tempelkan ke Sisi Kanan" : "Mode Mengambang"}
            className="rounded p-1 hover:opacity-80"
            style={{ color: "var(--hr-text-muted)" }}
          >
            {floating ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:opacity-80"
            style={{ color: "var(--hr-text-muted)" }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
        {/* Quoted Passage Preview */}
        <div
          className="rounded border-l-3 p-2.5 text-[11px] leading-relaxed"
          style={{
            backgroundColor: "var(--hr-bg)",
            borderLeftColor: colorHex,
            color: "var(--hr-text)",
          }}
        >
          <div className="line-clamp-4 italic">“{note.quote_text}”</div>
          <div
            className="mt-1.5 flex items-center justify-between text-[10px]"
            style={{ color: "var(--hr-text-faint)" }}
          >
            <span className="truncate">
              {note.chapter_title} • {note.percentage.toFixed(1)}%
            </span>
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard.writeText(note.quote_text)
              }
              title="Salin Kutipan"
              className="ml-2 shrink-0 hover:opacity-80"
            >
              <Copy className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Highlight Style & Color Picker */}
        <div>
          <div
            className="mb-1.5 text-[10px] font-semibold tracking-wider uppercase"
            style={{ color: "var(--hr-text-faint)" }}
          >
            Gaya & Warna Sorotan
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1">
              {STYLE_BUTTONS.map((btn) => {
                const active = style === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    title={btn.label}
                    onClick={() => setStyle(btn.id)}
                    className="flex h-7 w-7 items-center justify-center rounded border"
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
                    {btn.icon}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1">
              {HIGHLIGHT_PALETTES[style].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColorHex(hex)}
                  className="h-4.5 w-4.5 rounded-full border"
                  style={{
                    backgroundColor: hex,
                    borderColor:
                      colorHex.toLowerCase() === hex.toLowerCase()
                        ? "var(--hr-accent)"
                        : "rgba(128,128,128,0.4)",
                  }}
                />
              ))}
              <input
                type="color"
                value={colorHex}
                onChange={(e) => setColorHex(e.target.value)}
                title="Warna Kustom"
                className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </div>
          </div>
        </div>

        {/* Format Mode + Preview Switch */}
        <div className="flex items-center justify-between">
          <div className="flex gap-1">
            {(
              [
                { id: "text", label: "Teks" },
                { id: "markdown", label: "Markdown" },
                { id: "html", label: "HTML" },
              ] as { id: NoteContentFormat; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormat(opt.id)}
                className="rounded border px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor:
                    format === opt.id ? "var(--hr-selected)" : "var(--hr-bg)",
                  borderColor:
                    format === opt.id ? "var(--hr-accent)" : "var(--hr-border)",
                  color:
                    format === opt.id
                      ? "var(--hr-accent)"
                      : "var(--hr-text-muted)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {format !== "text" && (
            <button
              type="button"
              onClick={() => setPreviewMode((v) => !v)}
              className="flex items-center gap-1 rounded border px-2 py-0.5 text-[10px]"
              style={{
                backgroundColor: previewMode
                  ? "var(--hr-selected)"
                  : "var(--hr-bg)",
                borderColor: previewMode
                  ? "var(--hr-accent)"
                  : "var(--hr-border)",
                color: previewMode
                  ? "var(--hr-accent)"
                  : "var(--hr-text-muted)",
              }}
            >
              <Eye className="h-3 w-3" />
              <span>{previewMode ? "Edit" : "Pratinjau"}</span>
            </button>
          )}
        </div>

        {/* Note Editor or Sanitized Preview */}
        {previewMode && format !== "text" ? (
          <div
            className="hr-reader-prose min-h-36 rounded border p-2.5 text-xs leading-relaxed"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
            }}
            dangerouslySetInnerHTML={{
              __html:
                previewHtml ||
                "<p style='opacity:0.5'>Tidak ada isi catatan.</p>",
            }}
          />
        ) : (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={7}
            placeholder={
              format === "markdown"
                ? "Tulis catatan dalam Markdown (**tebal**, *miring*, - daftar)..."
                : format === "html"
                  ? "Tulis catatan HTML aman (disanitasi di Rust)..."
                  : "Tulis pemikiran, ringkasan, atau refleksi Anda... (Ctrl+Enter simpan)"
            }
            className="w-full resize-y rounded border p-2.5 text-xs leading-relaxed outline-none"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-text)",
            }}
          />
        )}

        {/* Tags */}
        <div>
          <div
            className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold tracking-wider uppercase"
            style={{ color: "var(--hr-text-faint)" }}
          >
            <Tag className="h-3 w-3" />
            <span>Tag Catatan</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {allTagOptions.map((tag) => {
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className="rounded-full border px-2 py-0.5 text-[10px] transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--hr-selected)"
                      : "var(--hr-bg)",
                    borderColor: active
                      ? "var(--hr-accent)"
                      : "var(--hr-border)",
                    color: active ? "var(--hr-accent)" : "var(--hr-text-muted)",
                  }}
                >
                  #{tag}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex gap-1">
            <input
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleAddNewTag();
                }
              }}
              placeholder="Tambah tag baru..."
              className="flex-1 rounded border px-2 py-1 text-[11px] outline-none"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
                color: "var(--hr-text)",
              }}
            />
            <button
              type="button"
              onClick={handleAddNewTag}
              className="flex items-center gap-0.5 rounded border px-2 py-1 text-[11px]"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
                color: "var(--hr-text)",
              }}
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div
        className="flex items-center justify-between border-t p-3"
        style={{ borderColor: "var(--hr-border)" }}
      >
        {onDelete && note.id ? (
          <button
            type="button"
            onClick={() => {
              void onDelete(note.id);
              onClose();
            }}
            className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px]"
            style={{
              borderColor: "var(--hr-border)",
              color: "var(--hr-red)",
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Hapus</span>
          </button>
        ) : (
          <span />
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="flex items-center gap-1.5 rounded border px-3 py-1 text-[11px] font-medium disabled:opacity-50"
          style={{
            backgroundColor: "var(--hr-selected)",
            borderColor: "var(--hr-accent)",
            color: "var(--hr-accent)",
          }}
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? "Menyimpan..." : "Simpan"}</span>
        </button>
      </div>
    </aside>
  );
}
