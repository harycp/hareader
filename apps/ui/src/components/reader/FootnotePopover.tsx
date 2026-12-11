import { useEffect, useMemo } from "react";
import { ArrowUpRight, Copy, X } from "lucide-react";
import type { ExtractedFootnote } from "../../lib/footnoteEngine";

interface FootnotePopoverProps {
  footnote: ExtractedFootnote;
  onJumpToSource: () => void;
  onClose: () => void;
}

export function FootnotePopover({
  footnote,
  onJumpToSource,
  onClose,
}: FootnotePopoverProps) {
  const pos = useMemo(() => {
    const width = 340;
    const estH = 180;
    const centerX = footnote.anchorRect.left + footnote.anchorRect.width / 2;
    const left = Math.max(
      14,
      Math.min(window.innerWidth - width - 14, centerX - width / 2),
    );
    const spaceBelow = window.innerHeight - footnote.anchorRect.bottom;
    const top =
      spaceBelow >= estH + 20
        ? footnote.anchorRect.bottom + 8
        : Math.max(48, footnote.anchorRect.top - estH - 8);
    return { left, top };
  }, [footnote.anchorRect]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-[340px] max-w-[92vw] rounded-md border shadow-2xl"
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        backgroundColor: "var(--hr-elevated)",
        borderColor: "var(--hr-border)",
        boxShadow: "var(--hr-shadow)",
      }}
    >
      <div
        className="flex items-center justify-between border-b px-3 py-1.5 text-[11px]"
        style={{ borderColor: "var(--hr-border-subtle)" }}
      >
        <span className="font-semibold" style={{ color: "var(--hr-accent)" }}>
          Catatan Kaki {footnote.label}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(footnote.plainText)}
            title="Salin Catatan Kaki"
            className="rounded p-1 hover:opacity-80"
            style={{ color: "var(--hr-text-muted)" }}
          >
            <Copy className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onJumpToSource}
            title="Lompat ke Sumber Catatan"
            className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] hover:opacity-80"
            style={{
              backgroundColor: "var(--hr-selected)",
              color: "var(--hr-accent)",
            }}
          >
            <span>Lompat</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 hover:opacity-80"
            style={{ color: "var(--hr-text-muted)" }}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div
        className="hr-reader-prose max-h-56 overflow-y-auto px-3 py-2.5 text-xs leading-relaxed"
        dangerouslySetInnerHTML={{ __html: footnote.html }}
      />
    </div>
  );
}
