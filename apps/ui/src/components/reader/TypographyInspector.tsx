import {
  AlignJustify,
  AlignLeft,
  Columns2,
  FileText,
  Minus,
  Plus,
  ScrollText,
} from "lucide-react";
import type {
  AppTheme,
  ReaderTypography,
  ReaderViewMode,
  WritingDirection,
} from "../../lib/tauri";

interface TypographyInspectorProps {
  theme: AppTheme;
  typography: ReaderTypography;
  onChangeTheme: (theme: AppTheme) => void;
  onPatchTypography: (patch: Partial<ReaderTypography>) => void;
}

const FONT_FAMILIES = [
  { label: "Literata Serif", value: "Literata, Georgia, Cambria, serif" },
  { label: "Inter Sans", value: "Inter, 'Segoe UI', system-ui, sans-serif" },
  { label: "Georgia", value: "Georgia, 'Times New Roman', serif" },
  { label: "JetBrains Mono", value: "'JetBrains Mono', Consolas, monospace" },
];

const THEMES: { id: AppTheme; label: string; bg: string; fg: string }[] = [
  { id: "obsidian_dark", label: "Obsidian", bg: "#1e2026", fg: "#dce0e5" },
  { id: "paper_light", label: "Paper", bg: "#fafafa", fg: "#242529" },
  { id: "warm_sepia", label: "Sepia", bg: "#f4efe6", fg: "#322a22" },
];

export function TypographyInspector({
  theme,
  typography,
  onChangeTheme,
  onPatchTypography,
}: TypographyInspectorProps) {
  return (
    <aside
      className="flex w-64 shrink-0 flex-col gap-4 overflow-y-auto border-l p-4 text-xs"
      style={{
        backgroundColor: "var(--hr-surface)",
        borderColor: "var(--hr-border)",
      }}
    >
      <div>
        <div
          className="mb-2 text-[10px] font-semibold tracking-wider uppercase"
          style={{ color: "var(--hr-text-faint)" }}
        >
          Tema Baca
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {THEMES.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTheme(t.id)}
                className="flex flex-col items-center gap-1 rounded border py-2 text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: t.bg,
                  color: t.fg,
                  borderColor: active ? "var(--hr-accent)" : "var(--hr-border)",
                  boxShadow: active ? "0 0 0 1px var(--hr-accent)" : "none",
                }}
              >
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div
          className="mb-2 text-[10px] font-semibold tracking-wider uppercase"
          style={{ color: "var(--hr-text-faint)" }}
        >
          Mode Tata Letak
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(
            [
              { id: "single", label: "Single", icon: <FileText className="h-3.5 w-3.5" /> },
              { id: "double", label: "Double", icon: <Columns2 className="h-3.5 w-3.5" /> },
              { id: "scroll", label: "Scroll", icon: <ScrollText className="h-3.5 w-3.5" /> },
            ] as { id: ReaderViewMode; label: string; icon: React.ReactNode }[]
          ).map((mode) => {
            const active = typography.view_mode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onPatchTypography({ view_mode: mode.id })}
                className="flex flex-col items-center gap-1 rounded border py-1.5 text-[11px]"
                style={{
                  backgroundColor: active
                    ? "var(--hr-selected)"
                    : "var(--hr-bg)",
                  borderColor: active ? "var(--hr-accent)" : "var(--hr-border)",
                  color: active ? "var(--hr-accent)" : "var(--hr-text-muted)",
                }}
              >
                {mode.icon}
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div
          className="mb-1.5 text-[10px] font-semibold tracking-wider uppercase"
          style={{ color: "var(--hr-text-faint)" }}
        >
          Jenis Huruf
        </div>
        <select
          value={typography.font_family}
          onChange={(e) => onPatchTypography({ font_family: e.target.value })}
          className="w-full rounded border px-2 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--hr-bg)",
            borderColor: "var(--hr-border)",
            color: "var(--hr-text)",
          }}
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span
            className="text-[10px] font-semibold tracking-wider uppercase"
            style={{ color: "var(--hr-text-faint)" }}
          >
            Ukuran Font
          </span>
          <span className="font-mono-hr text-[11px]">
            {Math.round(typography.font_size_px)}px
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              onPatchTypography({
                font_size_px: Math.max(12, typography.font_size_px - 1),
              })
            }
            className="flex h-7 w-7 items-center justify-center rounded border"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
            }}
          >
            <Minus className="h-3 w-3" />
          </button>
          <input
            type="range"
            min={12}
            max={32}
            step={1}
            value={typography.font_size_px}
            onChange={(e) =>
              onPatchTypography({ font_size_px: Number(e.target.value) })
            }
            className="flex-1 accent-[var(--hr-accent)]"
          />
          <button
            type="button"
            onClick={() =>
              onPatchTypography({
                font_size_px: Math.min(32, typography.font_size_px + 1),
              })
            }
            className="flex h-7 w-7 items-center justify-center rounded border"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
            }}
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span
            className="text-[10px] font-semibold tracking-wider uppercase"
            style={{ color: "var(--hr-text-faint)" }}
          >
            Spasi Baris
          </span>
          <span className="font-mono-hr text-[11px]">
            {typography.line_height.toFixed(2)}
          </span>
        </div>
        <input
          type="range"
          min={1.2}
          max={2.4}
          step={0.05}
          value={typography.line_height}
          onChange={(e) =>
            onPatchTypography({ line_height: Number(e.target.value) })
          }
          className="w-full accent-[var(--hr-accent)]"
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span
            className="text-[10px] font-semibold tracking-wider uppercase"
            style={{ color: "var(--hr-text-faint)" }}
          >
            Margin Horizontal
          </span>
          <span className="font-mono-hr text-[11px]">
            {Math.round(typography.margin_horizontal_px)}px
          </span>
        </div>
        <input
          type="range"
          min={16}
          max={140}
          step={4}
          value={typography.margin_horizontal_px}
          onChange={(e) =>
            onPatchTypography({ margin_horizontal_px: Number(e.target.value) })
          }
          className="w-full accent-[var(--hr-accent)]"
        />
      </div>

      <div>
        <div
          className="mb-1.5 text-[10px] font-semibold tracking-wider uppercase"
          style={{ color: "var(--hr-text-faint)" }}
        >
          Perataan & Arah Teks
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onPatchTypography({ text_align: "left" })}
            className="flex items-center justify-center gap-1.5 rounded border py-1.5 text-[11px]"
            style={{
              backgroundColor:
                typography.text_align === "left"
                  ? "var(--hr-selected)"
                  : "var(--hr-bg)",
              borderColor:
                typography.text_align === "left"
                  ? "var(--hr-accent)"
                  : "var(--hr-border)",
              color:
                typography.text_align === "left"
                  ? "var(--hr-accent)"
                  : "var(--hr-text-muted)",
            }}
          >
            <AlignLeft className="h-3.5 w-3.5" />
            <span>Kiri</span>
          </button>
          <button
            type="button"
            onClick={() => onPatchTypography({ text_align: "justify" })}
            className="flex items-center justify-center gap-1.5 rounded border py-1.5 text-[11px]"
            style={{
              backgroundColor:
                typography.text_align === "justify"
                  ? "var(--hr-selected)"
                  : "var(--hr-bg)",
              borderColor:
                typography.text_align === "justify"
                  ? "var(--hr-accent)"
                  : "var(--hr-border)",
              color:
                typography.text_align === "justify"
                  ? "var(--hr-accent)"
                  : "var(--hr-text-muted)",
            }}
          >
            <AlignJustify className="h-3.5 w-3.5" />
            <span>Rata</span>
          </button>
        </div>

        <div className="mt-1.5 grid grid-cols-3 gap-1">
          {(
            [
              { id: "ltr", label: "LTR" },
              { id: "rtl", label: "RTL" },
              { id: "verticalrl", label: "Vert CJK" },
            ] as { id: WritingDirection; label: string }[]
          ).map((dir) => {
            const active = typography.direction === dir.id;
            return (
              <button
                key={dir.id}
                type="button"
                onClick={() => onPatchTypography({ direction: dir.id })}
                className="rounded border py-1 text-[10px] font-medium"
                style={{
                  backgroundColor: active
                    ? "var(--hr-selected)"
                    : "var(--hr-bg)",
                  borderColor: active ? "var(--hr-accent)" : "var(--hr-border)",
                  color: active ? "var(--hr-accent)" : "var(--hr-text-muted)",
                }}
              >
                {dir.label}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
