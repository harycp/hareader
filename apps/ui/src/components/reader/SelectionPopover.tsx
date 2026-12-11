import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  Globe,
  Highlighter,
  Image as ImageIcon,
  MessageSquarePlus,
  Search,
  Strikethrough,
  Underline,
  Waves,
} from "lucide-react";
import { HIGHLIGHT_PALETTES } from "../../lib/highlightEngine";
import type { HighlightStyle } from "../../lib/tauri";

export interface SelectionPopoverAnchor {
  text: string;
  rect: { left: number; top: number; bottom: number; width: number };
}

interface SelectionPopoverProps {
  anchor: SelectionPopoverAnchor;
  initialStyle?: HighlightStyle;
  initialColor?: string;
  onHighlight: (
    style: HighlightStyle,
    colorHex: string,
  ) => Promise<void> | void;
  onAddNote: (style: HighlightStyle, colorHex: string) => Promise<void> | void;
  onCopy: (text: string) => void;
  onQuoteCard: (text: string) => void;
  onSearchInBook?: (text: string) => void;
  onSearchWeb: (text: string) => void;
  onDismiss: () => void;
}

const STYLE_OPTIONS: {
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
  {
    id: "wavy",
    label: "Bergelombang",
    icon: <Waves className="h-3.5 w-3.5" />,
  },
  {
    id: "strikethrough",
    label: "Coret",
    icon: <Strikethrough className="h-3.5 w-3.5" />,
  },
];

export function SelectionPopover({
  anchor,
  initialStyle = "background",
  initialColor,
  onHighlight,
  onAddNote,
  onCopy,
  onQuoteCard,
  onSearchInBook,
  onSearchWeb,
  onDismiss,
}: SelectionPopoverProps) {
  const [style, setStyle] = useState<HighlightStyle>(initialStyle);
  const [customHex, setCustomHex] = useState<string>(
    initialColor || HIGHLIGHT_PALETTES[initialStyle][0],
  );
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const palette = HIGHLIGHT_PALETTES[style];

  // Single-flight guard preventing duplicate note inserts on rapid double-clicks
  const runOnce = async (fn: () => Promise<void> | void) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await fn();
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // Auto-flip & viewport clamp so popover never clips outside window bounds
  const pos = useMemo(() => {
    const estW = 312;
    const estH = 92;
    const centerX = anchor.rect.left + anchor.rect.width / 2;
    const left = Math.max(
      12,
      Math.min(window.innerWidth - estW - 12, centerX - estW / 2),
    );
    const preferTop = anchor.rect.top - estH - 10;
    const top =
      preferTop >= 44
        ? preferTop
        : Math.min(window.innerHeight - estH - 12, anchor.rect.bottom + 10);
    return { left, top };
  }, [anchor.rect]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onDismiss]);

  return (
    <div
      ref={popoverRef}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-[312px] rounded-md border p-2 shadow-2xl"
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        backgroundColor: "var(--hr-elevated)",
        borderColor: "var(--hr-border)",
        boxShadow: "var(--hr-shadow)",
      }}
    >
      {/* Row 1: Style switcher + Color Swatches + Custom Color Picker */}
      <div
        className="flex items-center justify-between gap-2 pb-2 border-b"
        style={{ borderColor: "var(--hr-border-subtle)" }}
      >
        <div className="flex items-center gap-0.5">
          {STYLE_OPTIONS.map((opt) => {
            const active = style === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={submitting}
                title={opt.label}
                onClick={() => {
                  setStyle(opt.id);
                  setCustomHex(HIGHLIGHT_PALETTES[opt.id][0]);
                }}
                className="flex h-6 w-6 items-center justify-center rounded transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: active
                    ? "var(--hr-selected)"
                    : "transparent",
                  color: active ? "var(--hr-accent)" : "var(--hr-text-muted)",
                }}
              >
                {opt.icon}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          {palette.map((hex) => (
            <button
              key={hex}
              type="button"
              disabled={submitting}
              title={`Sorot (${hex})`}
              onClick={() => {
                setCustomHex(hex);
                void runOnce(() => onHighlight(style, hex));
              }}
              className="h-4.5 w-4.5 rounded-full border transition-transform hover:scale-110 disabled:opacity-50"
              style={{
                backgroundColor: hex,
                borderColor:
                  customHex.toLowerCase() === hex.toLowerCase()
                    ? "var(--hr-accent)"
                    : "rgba(128,128,128,0.45)",
              }}
            />
          ))}
          <label
            title="Pilih Warna Kustom"
            className="flex h-4.5 w-4.5 cursor-pointer items-center justify-center overflow-hidden rounded-full border text-[9px] font-bold"
            style={{
              borderColor: "var(--hr-border)",
              background:
                "conic-gradient(#ef4444, #f59e0b, #10b981, #3b82f6, #a855f7, #ef4444)",
            }}
          >
            <input
              type="color"
              disabled={submitting}
              value={customHex}
              onChange={(e) => {
                setCustomHex(e.target.value);
                void runOnce(() => onHighlight(style, e.target.value));
              }}
              className="h-0 w-0 opacity-0"
            />
          </label>
        </div>
      </div>

      {/* Row 2: Quick Actions */}
      <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px]">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void runOnce(() => onAddNote(style, customHex))}
          className="flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors hover:opacity-90 disabled:opacity-50"
          style={{
            backgroundColor: "var(--hr-selected)",
            color: "var(--hr-accent)",
          }}
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>{submitting ? "Menyimpan..." : "Catatan"}</span>
        </button>

        <button
          type="button"
          onClick={() => onCopy(anchor.text)}
          title="Salin Teks"
          className="flex items-center gap-1 rounded px-1.5 py-1 hover:opacity-80"
          style={{ color: "var(--hr-text)" }}
        >
          <Copy className="h-3.5 w-3.5" />
          <span>Salin</span>
        </button>

        <button
          type="button"
          onClick={() => onQuoteCard(anchor.text)}
          title="Buat Kartu Kutipan"
          className="flex items-center gap-1 rounded px-1.5 py-1 hover:opacity-80"
          style={{ color: "var(--hr-text)" }}
        >
          <ImageIcon className="h-3.5 w-3.5" />
          <span>Kartu</span>
        </button>

        {onSearchInBook && (
          <button
            type="button"
            onClick={() => onSearchInBook(anchor.text)}
            title="Cari di Buku"
            className="rounded p-1 hover:opacity-80"
            style={{ color: "var(--hr-text-muted)" }}
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => onSearchWeb(anchor.text)}
          title="Cari di Web"
          className="rounded p-1 hover:opacity-80"
          style={{ color: "var(--hr-text-muted)" }}
        >
          <Globe className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
