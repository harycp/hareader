import {
  ArrowRight,
  Circle,
  Eraser,
  Highlighter,
  Minus,
  MousePointer2,
  PenTool,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import type { InkLineStyle, InkShapeKind } from "../../lib/tauri";

export type ActiveInkTool =
  | "read"
  | "pen"
  | "highlighter"
  | "shape"
  | "text"
  | "eraser_partial"
  | "eraser_stroke";

export interface PdfInkToolState {
  tool: ActiveInkTool;
  color: string;
  opacity: number;
  widthPx: number;
  lineStyle: InkLineStyle;
  shape: InkShapeKind;
  fontSizePx: number;
}

export const DEFAULT_INK_TOOL_STATE: PdfInkToolState = {
  tool: "read",
  color: "#EF4444",
  opacity: 0.92,
  widthPx: 3,
  lineStyle: "solid",
  shape: "rect",
  fontSizePx: 16,
};

const INK_SWATCHES = [
  "#EF4444",
  "#F59E0B",
  "#10B981",
  "#3B82F6",
  "#A855F7",
  "#111827",
];

interface PdfInkToolbarProps {
  state: PdfInkToolState;
  canUndo: boolean;
  canRedo: boolean;
  onChange: (patch: Partial<PdfInkToolState>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearPage: () => void;
}

export function PdfInkToolbar({
  state,
  canUndo,
  canRedo,
  onChange,
  onUndo,
  onRedo,
  onClearPage,
}: PdfInkToolbarProps) {
  const isDrawing = state.tool !== "read";

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
      style={{
        backgroundColor: "var(--hr-bg)",
        borderColor: "var(--hr-border-subtle)",
      }}
    >
      {/* Left: Tool Mode Switcher */}
      <div className="flex flex-wrap items-center gap-1">
        {(
          [
            {
              id: "read",
              label: "Baca & Pilih",
              icon: <MousePointer2 className="h-3.5 w-3.5" />,
            },
            {
              id: "pen",
              label: "Pena",
              icon: <PenTool className="h-3.5 w-3.5" />,
            },
            {
              id: "highlighter",
              label: "Stabilo",
              icon: <Highlighter className="h-3.5 w-3.5" />,
            },
            {
              id: "shape",
              label: "Bentuk",
              icon: <Square className="h-3.5 w-3.5" />,
            },
            {
              id: "text",
              label: "Teks",
              icon: <Type className="h-3.5 w-3.5" />,
            },
            {
              id: "eraser_partial",
              label: "Hapus Sebagian",
              icon: <Eraser className="h-3.5 w-3.5" />,
            },
            {
              id: "eraser_stroke",
              label: "Hapus Goresan",
              icon: <Eraser className="h-3.5 w-3.5 opacity-60" />,
            },
          ] as { id: ActiveInkTool; label: string; icon: React.ReactNode }[]
        ).map((item) => {
          const active = state.tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === "highlighter") {
                  onChange({
                    tool: item.id,
                    opacity: 0.38,
                    widthPx: Math.max(12, state.widthPx),
                  });
                } else if (item.id === "pen") {
                  onChange({
                    tool: item.id,
                    opacity: 0.95,
                    widthPx: Math.min(6, Math.max(2, state.widthPx)),
                  });
                } else {
                  onChange({ tool: item.id });
                }
              }}
              className="flex items-center gap-1 rounded border px-2 py-0.5 transition-colors"
              style={{
                backgroundColor: active ? "var(--hr-selected)" : "var(--hr-surface)",
                borderColor: active ? "var(--hr-accent)" : "var(--hr-border)",
                color: active ? "var(--hr-accent)" : "var(--hr-text-muted)",
              }}
            >
              {item.icon}
              <span className="hidden md:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Center: Contextual Tool Properties */}
      {isDrawing && (
        <div className="flex flex-wrap items-center gap-2">
          {state.tool === "shape" && (
            <div className="flex items-center gap-0.5">
              {(
                [
                  { id: "rect", icon: <Square className="h-3 w-3" />, title: "Persegi" },
                  { id: "circle", icon: <Circle className="h-3 w-3" />, title: "Lingkaran" },
                  { id: "ellipse", icon: <span className="text-[10px]">⬭</span>, title: "Elips" },
                  { id: "line", icon: <Minus className="h-3 w-3" />, title: "Garis" },
                  { id: "arrow", icon: <ArrowRight className="h-3 w-3" />, title: "Panah" },
                ] as { id: InkShapeKind; icon: React.ReactNode; title: string }[]
              ).map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  title={sh.title}
                  onClick={() => onChange({ shape: sh.id })}
                  className="flex h-6 w-6 items-center justify-center rounded border"
                  style={{
                    backgroundColor:
                      state.shape === sh.id ? "var(--hr-selected)" : "var(--hr-surface)",
                    borderColor:
                      state.shape === sh.id ? "var(--hr-accent)" : "var(--hr-border)",
                    color:
                      state.shape === sh.id ? "var(--hr-accent)" : "var(--hr-text-muted)",
                  }}
                >
                  {sh.icon}
                </button>
              ))}
            </div>
          )}

          {state.tool !== "eraser_partial" && state.tool !== "eraser_stroke" && (
            <div className="flex items-center gap-1">
              {INK_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChange({ color: hex })}
                  className="h-4 w-4 rounded-full border"
                  style={{
                    backgroundColor: hex,
                    borderColor:
                      state.color.toLowerCase() === hex.toLowerCase()
                        ? "var(--hr-accent)"
                        : "rgba(128,128,128,0.45)",
                  }}
                />
              ))}
              <input
                type="color"
                value={state.color}
                onChange={(e) => onChange({ color: e.target.value })}
                className="h-4.5 w-4.5 cursor-pointer border-0 bg-transparent p-0"
              />
            </div>
          )}

          {state.tool === "text" ? (
            <div className="flex items-center gap-1">
              <span style={{ color: "var(--hr-text-faint)" }}>Ukuran</span>
              <input
                type="range"
                min={10}
                max={42}
                value={state.fontSizePx}
                onChange={(e) => onChange({ fontSizePx: Number(e.target.value) })}
                className="w-16 accent-[var(--hr-accent)]"
              />
              <span className="font-mono-hr w-7">{state.fontSizePx}</span>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <span style={{ color: "var(--hr-text-faint)" }}>
                {state.tool.startsWith("eraser") ? "Radius" : "Tebal"}
              </span>
              <input
                type="range"
                min={1}
                max={state.tool === "highlighter" || state.tool.startsWith("eraser") ? 36 : 16}
                value={state.widthPx}
                onChange={(e) => onChange({ widthPx: Number(e.target.value) })}
                className="w-16 accent-[var(--hr-accent)]"
              />
              <span className="font-mono-hr w-6">{state.widthPx}</span>
            </div>
          )}

          {(state.tool === "pen" || state.tool === "shape") && (
            <select
              value={state.lineStyle}
              onChange={(e) =>
                onChange({ lineStyle: e.target.value as InkLineStyle })
              }
              className="rounded border px-1.5 py-0.5 text-[10px] outline-none"
              style={{
                backgroundColor: "var(--hr-surface)",
                borderColor: "var(--hr-border)",
                color: "var(--hr-text)",
              }}
            >
              <option value="solid">Solid</option>
              <option value="dashed">Putus-putus</option>
              <option value="dotted">Titik</option>
            </select>
          )}

          {(state.tool === "highlighter" || state.tool === "shape") && (
            <div className="flex items-center gap-1">
              <span style={{ color: "var(--hr-text-faint)" }}>Opasitas</span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={state.opacity}
                onChange={(e) => onChange({ opacity: Number(e.target.value) })}
                className="w-14 accent-[var(--hr-accent)]"
              />
            </div>
          )}
        </div>
      )}

      {/* Right: Undo / Redo / Clear Page */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={!canUndo}
          onClick={onUndo}
          title="Undo (Ctrl+Z)"
          className="rounded border p-1 disabled:opacity-35"
          style={{
            backgroundColor: "var(--hr-surface)",
            borderColor: "var(--hr-border)",
          }}
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!canRedo}
          onClick={onRedo}
          title="Redo (Ctrl+Y)"
          className="rounded border p-1 disabled:opacity-35"
          style={{
            backgroundColor: "var(--hr-surface)",
            borderColor: "var(--hr-border)",
          }}
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onClearPage}
          title="Bersihkan Tinta Halaman Ini"
          className="flex items-center gap-1 rounded border px-1.5 py-0.5"
          style={{
            backgroundColor: "var(--hr-surface)",
            borderColor: "var(--hr-border)",
            color: "var(--hr-red)",
          }}
        >
          <Trash2 className="h-3 w-3" />
          <span className="hidden lg:inline">Bersihkan</span>
        </button>
      </div>
    </div>
  );
}
