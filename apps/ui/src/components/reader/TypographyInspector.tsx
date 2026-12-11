import { useState } from "react";
import {
  AlignJustify,
  AlignLeft,
  Bold,
  Columns2,
  FileText,
  Italic,
  Minus,
  Plus,
  RotateCcw,
  ScrollText,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { PAPER_PRESET_THEMES } from "../../lib/readingAids";
import type {
  AppTheme,
  BookStyleOverride,
  CustomFont,
  ReaderTypography,
  ReaderViewMode,
  TextColorWordGroup,
  TextRule,
  WritingDirection,
} from "../../lib/tauri";

interface TypographyInspectorProps {
  bookId: string;
  theme: AppTheme;
  typography: ReaderTypography;
  bookOverride: BookStyleOverride | null;
  customFonts: CustomFont[];
  textRules: TextRule[];
  autoScrollActive: boolean;
  onChangeTheme: (theme: AppTheme) => void;
  onPatchTypography: (patch: Partial<ReaderTypography>) => void;
  onTogglePerBookOverride: (enabled: boolean) => void;
  onUpdateBookCustomCss: (css: string) => void;
  onResetBookOverride: () => void;
  onImportCustomFont: () => Promise<void>;
  onUpsertTextRule: (rule: TextRule) => Promise<void>;
  onDeleteTextRule: (ruleId: string) => Promise<void>;
  onToggleAutoScroll: () => void;
  onOpenRsvp: () => void;
}

type InspectorTab = "theme" | "layout" | "aids" | "rules";

const BUILTIN_FONTS = [
  { label: "Literata Serif", value: "Literata, Georgia, Cambria, serif" },
  { label: "Inter Sans", value: "Inter, 'Segoe UI', system-ui, sans-serif" },
  { label: "Georgia", value: "Georgia, 'Times New Roman', serif" },
  { label: "JetBrains Mono", value: "'JetBrains Mono', Consolas, monospace" },
];

const APP_THEMES: { id: AppTheme; label: string; bg: string; fg: string }[] = [
  { id: "obsidian_dark", label: "Obsidian", bg: "#1e2026", fg: "#dce0e5" },
  { id: "paper_light", label: "Paper", bg: "#fafafa", fg: "#242529" },
  { id: "warm_sepia", label: "Sepia", bg: "#f4efe6", fg: "#322a22" },
];

const WORD_GROUP_PALETTE = [
  "#e06c75",
  "#d19a66",
  "#e5c07b",
  "#98c379",
  "#56b6c2",
  "#61afef",
  "#c678dd",
  "#f472b6",
  "#fb923c",
  "#a3e635",
];

const RULE_HIGHLIGHT_SWATCHES = [
  "#FEF3CD",
  "#D4EDDA",
  "#D6EAF8",
  "#FADBD8",
  "#E8DAEF",
  "#FDEBD0",
];

export function TypographyInspector({
  bookId,
  theme,
  typography,
  bookOverride,
  customFonts,
  textRules,
  autoScrollActive,
  onChangeTheme,
  onPatchTypography,
  onTogglePerBookOverride,
  onUpdateBookCustomCss,
  onResetBookOverride,
  onImportCustomFont,
  onUpsertTextRule,
  onDeleteTextRule,
  onToggleAutoScroll,
  onOpenRsvp,
}: TypographyInspectorProps) {
  const [tab, setTab] = useState<InspectorTab>("theme");
  const [ruleName, setRuleName] = useState("");
  const [rulePattern, setRulePattern] = useState("");
  const [ruleReplacement, setRuleReplacement] = useState("");
  const [ruleAction, setRuleAction] = useState<
    "replace" | "delete" | "highlight"
  >("replace");
  const [ruleRegex, setRuleRegex] = useState(false);
  const [ruleCaseSensitive, setRuleCaseSensitive] = useState(false);
  const [ruleHighlightColor, setRuleHighlightColor] = useState("#FEF3CD");
  const [ruleBookOnly, setRuleBookOnly] = useState(true);

  // Custom semantic word group draft state
  const [wgLabel, setWgLabel] = useState("");
  const [wgWords, setWgWords] = useState("");
  const [wgColor, setWgColor] = useState(WORD_GROUP_PALETTE[0]);
  const [wgWholeWord, setWgWholeWord] = useState(true);

  const perBookEnabled = Boolean(bookOverride?.enabled);

  const allFonts = [
    ...BUILTIN_FONTS,
    ...customFonts.map((f) => ({
      label: `${f.family_name} (Lokal)`,
      value: `'${f.family_name}', serif`,
    })),
  ];

  const handleAddWordGroup = () => {
    const parsedWords = wgWords
      .split(/[,;\n]+/)
      .map((w) => w.trim())
      .filter((w) => w.length > 0);
    if (parsedWords.length === 0) return;

    const nextGroup: TextColorWordGroup = {
      id: `wg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: wgLabel.trim() || parsedWords[0].slice(0, 20),
      words: parsedWords,
      color_hex: wgColor,
      whole_word: wgWholeWord,
      enabled: true,
    };
    const existing = typography.text_color.word_groups ?? [];
    onPatchTypography({
      text_color: {
        ...typography.text_color,
        word_groups: [...existing, nextGroup],
      },
    });
    setWgLabel("");
    setWgWords("");
  };

  const handleToggleWordGroup = (groupId: string, enabled: boolean) => {
    const existing = typography.text_color.word_groups ?? [];
    onPatchTypography({
      text_color: {
        ...typography.text_color,
        word_groups: existing.map((g) =>
          g.id === groupId ? { ...g, enabled } : g,
        ),
      },
    });
  };

  const handleDeleteWordGroup = (groupId: string) => {
    const existing = typography.text_color.word_groups ?? [];
    onPatchTypography({
      text_color: {
        ...typography.text_color,
        word_groups: existing.filter((g) => g.id !== groupId),
      },
    });
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rulePattern.trim()) return;
    const now = new Date().toISOString();
    await onUpsertTextRule({
      id: "",
      book_id: ruleBookOnly ? bookId : null,
      name: ruleName.trim() || rulePattern.trim().slice(0, 24),
      pattern: rulePattern,
      replacement: ruleReplacement,
      action: ruleAction,
      is_regex: ruleRegex,
      case_sensitive: ruleCaseSensitive,
      highlight_color: ruleAction === "highlight" ? ruleHighlightColor : null,
      enabled: true,
      sort_order: textRules.length,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    });
    setRuleName("");
    setRulePattern("");
    setRuleReplacement("");
  };

  return (
    <aside
      className="flex w-72 shrink-0 flex-col border-l text-xs"
      style={{
        backgroundColor: "var(--hr-surface)",
        borderColor: "var(--hr-border)",
      }}
    >
      {/* Per-Book Style Override Header Banner */}
      <div
        className="flex items-center justify-between border-b px-3 py-2"
        style={{ borderColor: "var(--hr-border-subtle)" }}
      >
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium">
          <input
            type="checkbox"
            checked={perBookEnabled}
            onChange={(e) => onTogglePerBookOverride(e.target.checked)}
            className="accent-[var(--hr-accent)]"
          />
          <span>Gaya Khusus Buku Ini</span>
        </label>
        {perBookEnabled && (
          <button
            type="button"
            onClick={onResetBookOverride}
            title="Reset ke Gaya Global"
            className="flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px]"
            style={{
              borderColor: "var(--hr-border)",
              color: "var(--hr-text-muted)",
            }}
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* 4 Compact Tabs */}
      <div
        className="grid grid-cols-4 border-b p-1 text-[10px] font-medium"
        style={{ borderColor: "var(--hr-border-subtle)" }}
      >
        {(
          [
            { id: "theme", label: "Tema" },
            { id: "layout", label: "Tata Letak" },
            { id: "aids", label: "Bantu Baca" },
            { id: "rules", label: "Aturan" },
          ] as { id: InspectorTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="rounded py-1 transition-colors"
            style={{
              backgroundColor:
                tab === t.id ? "var(--hr-selected)" : "transparent",
              color: tab === t.id ? "var(--hr-accent)" : "var(--hr-text-muted)",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-3.5">
        {tab === "theme" && (
          <>
            {/* Workspace Theme */}
            <div>
              <div
                className="mb-1.5 text-[10px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--hr-text-faint)" }}
              >
                Tema Workspace
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {APP_THEMES.map((t) => {
                  const active = theme === t.id && !typography.preset_theme;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        onChangeTheme(t.id);
                        onPatchTypography({
                          preset_theme: "",
                          custom_bg_hex: "",
                          custom_fg_hex: "",
                        });
                      }}
                      className="rounded border py-1.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: t.bg,
                        color: t.fg,
                        borderColor: active
                          ? "var(--hr-accent)"
                          : "var(--hr-border)",
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 20 Curated Eye-Care Paper Presets */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span
                  className="text-[10px] font-semibold tracking-wider uppercase"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  20 Preset Kertas Baca
                </span>
                {typography.preset_theme && (
                  <button
                    type="button"
                    onClick={() =>
                      onPatchTypography({
                        preset_theme: "",
                        custom_bg_hex: "",
                        custom_fg_hex: "",
                      })
                    }
                    className="text-[10px] underline"
                    style={{ color: "var(--hr-text-muted)" }}
                  >
                    Default
                  </button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PAPER_PRESET_THEMES.map((preset) => {
                  const active = typography.preset_theme === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      title={preset.name}
                      onClick={() =>
                        onPatchTypography({
                          preset_theme: preset.id,
                          custom_bg_hex: "",
                          custom_fg_hex: "",
                        })
                      }
                      className="flex flex-col items-center justify-center rounded border py-1.5 text-[9px] font-medium"
                      style={{
                        backgroundColor: preset.bg,
                        color: preset.fg,
                        borderColor: active
                          ? "var(--hr-accent)"
                          : "var(--hr-border)",
                        boxShadow: active
                          ? "0 0 0 1px var(--hr-accent)"
                          : "none",
                      }}
                    >
                      <span>Aa</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Background & Text Colors */}
            <div className="grid grid-cols-2 gap-2">
              <label
                className="flex items-center justify-between rounded border px-2 py-1.5 text-[11px]"
                style={{
                  borderColor: "var(--hr-border)",
                  backgroundColor: "var(--hr-bg)",
                }}
              >
                <span>Latar</span>
                <input
                  type="color"
                  value={typography.custom_bg_hex || "#1e2026"}
                  onChange={(e) =>
                    onPatchTypography({
                      custom_bg_hex: e.target.value,
                      preset_theme: "",
                    })
                  }
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
              <label
                className="flex items-center justify-between rounded border px-2 py-1.5 text-[11px]"
                style={{
                  borderColor: "var(--hr-border)",
                  backgroundColor: "var(--hr-bg)",
                }}
              >
                <span>Teks</span>
                <input
                  type="color"
                  value={typography.custom_fg_hex || "#dce0e5"}
                  onChange={(e) =>
                    onPatchTypography({
                      custom_fg_hex: e.target.value,
                      preset_theme: "",
                    })
                  }
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                />
              </label>
            </div>

            {/* Brightness Dimmer */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span
                  className="text-[10px] font-semibold tracking-wider uppercase"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  Kecerahan Layar Baca
                </span>
                <span className="font-mono-hr text-[11px]">
                  {Math.round((typography.brightness ?? 1) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.1}
                step={0.05}
                value={typography.brightness ?? 1}
                onChange={(e) =>
                  onPatchTypography({ brightness: Number(e.target.value) })
                }
                className="w-full accent-[var(--hr-accent)]"
              />
            </div>

            {/* Per-Book Custom CSS */}
            <div>
              <div
                className="mb-1 text-[10px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--hr-text-faint)" }}
              >
                CSS Kustom Buku Ini
              </div>
              <textarea
                rows={4}
                value={bookOverride?.custom_css ?? ""}
                onChange={(e) => onUpdateBookCustomCss(e.target.value)}
                placeholder=".hr-book-scope p { text-indent: 1.5em; }"
                className="font-mono-hr w-full rounded border p-2 text-[10px] outline-none"
                style={{
                  backgroundColor: "var(--hr-bg)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text)",
                }}
              />
            </div>
          </>
        )}

        {tab === "layout" && (
          <>
            {/* View Mode */}
            <div>
              <div
                className="mb-1.5 text-[10px] font-semibold tracking-wider uppercase"
                style={{ color: "var(--hr-text-faint)" }}
              >
                Mode Tata Letak
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    {
                      id: "single",
                      label: "Single",
                      icon: <FileText className="h-3.5 w-3.5" />,
                    },
                    {
                      id: "double",
                      label: "Double",
                      icon: <Columns2 className="h-3.5 w-3.5" />,
                    },
                    {
                      id: "scroll",
                      label: "Scroll",
                      icon: <ScrollText className="h-3.5 w-3.5" />,
                    },
                  ] as {
                    id: ReaderViewMode;
                    label: string;
                    icon: React.ReactNode;
                  }[]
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
                        borderColor: active
                          ? "var(--hr-accent)"
                          : "var(--hr-border)",
                        color: active
                          ? "var(--hr-accent)"
                          : "var(--hr-text-muted)",
                      }}
                    >
                      {mode.icon}
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font Family + Fallback Font + Local Custom Font Import */}
            <div className="space-y-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span
                    className="text-[10px] font-semibold tracking-wider uppercase"
                    style={{ color: "var(--hr-text-faint)" }}
                  >
                    Jenis Huruf Utama
                  </span>
                  <button
                    type="button"
                    onClick={() => void onImportCustomFont()}
                    className="flex items-center gap-1 text-[10px] hover:underline"
                    style={{ color: "var(--hr-accent)" }}
                  >
                    <Upload className="h-3 w-3" />
                    <span>Impor Font</span>
                  </button>
                </div>
                <select
                  value={typography.font_family}
                  onChange={(e) =>
                    onPatchTypography({ font_family: e.target.value })
                  }
                  className="w-full rounded border px-2 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--hr-bg)",
                    borderColor: "var(--hr-border)",
                    color: "var(--hr-text)",
                  }}
                >
                  {allFonts.map((f) => (
                    <option key={f.label} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div
                  className="mb-1 text-[10px] font-semibold tracking-wider uppercase"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  Font Cadangan (Fallback / CJK)
                </div>
                <select
                  value={typography.sub_font_family ?? ""}
                  onChange={(e) =>
                    onPatchTypography({ sub_font_family: e.target.value })
                  }
                  className="w-full rounded border px-2 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--hr-bg)",
                    borderColor: "var(--hr-border)",
                    color: "var(--hr-text)",
                  }}
                >
                  <option value="">Otomatis (Default Sistem)</option>
                  {allFonts.map((f) => (
                    <option key={`sub-${f.label}`} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Bold / Italic / Paragraph Indent toggles */}
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onPatchTypography({ bold_text: !typography.bold_text })
                  }
                  className="flex items-center justify-center gap-1 rounded border py-1 text-[10px]"
                  style={{
                    backgroundColor: typography.bold_text
                      ? "var(--hr-selected)"
                      : "var(--hr-bg)",
                    borderColor: typography.bold_text
                      ? "var(--hr-accent)"
                      : "var(--hr-border)",
                    color: typography.bold_text
                      ? "var(--hr-accent)"
                      : "var(--hr-text-muted)",
                  }}
                >
                  <Bold className="h-3 w-3" />
                  <span>Tebal</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onPatchTypography({ italic_text: !typography.italic_text })
                  }
                  className="flex items-center justify-center gap-1 rounded border py-1 text-[10px]"
                  style={{
                    backgroundColor: typography.italic_text
                      ? "var(--hr-selected)"
                      : "var(--hr-bg)",
                    borderColor: typography.italic_text
                      ? "var(--hr-accent)"
                      : "var(--hr-border)",
                    color: typography.italic_text
                      ? "var(--hr-accent)"
                      : "var(--hr-text-muted)",
                  }}
                >
                  <Italic className="h-3 w-3" />
                  <span>Miring</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onPatchTypography({
                      paragraph_indent: !typography.paragraph_indent,
                    })
                  }
                  className="rounded border py-1 text-[10px]"
                  style={{
                    backgroundColor: typography.paragraph_indent
                      ? "var(--hr-selected)"
                      : "var(--hr-bg)",
                    borderColor: typography.paragraph_indent
                      ? "var(--hr-accent)"
                      : "var(--hr-border)",
                    color: typography.paragraph_indent
                      ? "var(--hr-accent)"
                      : "var(--hr-text-muted)",
                  }}
                >
                  Indentasi
                </button>
              </div>
            </div>

            {/* Font Size */}
            <div>
              <div className="mb-1 flex items-center justify-between">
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
                  className="flex h-6 w-6 items-center justify-center rounded border"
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
                  max={36}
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
                      font_size_px: Math.min(36, typography.font_size_px + 1),
                    })
                  }
                  className="flex h-6 w-6 items-center justify-center rounded border"
                  style={{
                    backgroundColor: "var(--hr-bg)",
                    borderColor: "var(--hr-border)",
                  }}
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Line Height, Letter Spacing, Paragraph Spacing, Margins & Page Gap */}
            <div className="space-y-2.5">
              <div>
                <div className="mb-0.5 flex justify-between text-[10px]">
                  <span style={{ color: "var(--hr-text-faint)" }}>
                    SPASI BARIS
                  </span>
                  <span className="font-mono-hr">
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
                <div className="mb-0.5 flex justify-between text-[10px]">
                  <span style={{ color: "var(--hr-text-faint)" }}>
                    SPASI HURUF
                  </span>
                  <span className="font-mono-hr">
                    {typography.letter_spacing_px.toFixed(1)}px
                  </span>
                </div>
                <input
                  type="range"
                  min={-1}
                  max={4}
                  step={0.2}
                  value={typography.letter_spacing_px}
                  onChange={(e) =>
                    onPatchTypography({
                      letter_spacing_px: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[var(--hr-accent)]"
                />
              </div>

              <div>
                <div className="mb-0.5 flex justify-between text-[10px]">
                  <span style={{ color: "var(--hr-text-faint)" }}>
                    JARAK PARAGRAF
                  </span>
                  <span className="font-mono-hr">
                    {Math.round(typography.paragraph_spacing_px)}px
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={36}
                  step={2}
                  value={typography.paragraph_spacing_px}
                  onChange={(e) =>
                    onPatchTypography({
                      paragraph_spacing_px: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[var(--hr-accent)]"
                />
              </div>

              <div>
                <div className="mb-0.5 flex justify-between text-[10px]">
                  <span style={{ color: "var(--hr-text-faint)" }}>
                    MARGIN HORIZONTAL
                  </span>
                  <span className="font-mono-hr">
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
                    onPatchTypography({
                      margin_horizontal_px: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[var(--hr-accent)]"
                />
              </div>

              <div>
                <div className="mb-0.5 flex justify-between text-[10px]">
                  <span style={{ color: "var(--hr-text-faint)" }}>
                    MARGIN VERTIKAL
                  </span>
                  <span className="font-mono-hr">
                    {Math.round(typography.margin_vertical_px)}px
                  </span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={100}
                  step={4}
                  value={typography.margin_vertical_px}
                  onChange={(e) =>
                    onPatchTypography({
                      margin_vertical_px: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[var(--hr-accent)]"
                />
              </div>

              {typography.view_mode === "double" && (
                <div>
                  <div className="mb-0.5 flex justify-between text-[10px]">
                    <span style={{ color: "var(--hr-text-faint)" }}>
                      JARAK KOLOM (DOUBLE)
                    </span>
                    <span className="font-mono-hr">
                      {Math.round(typography.page_gap_px)}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={80}
                    step={4}
                    value={typography.page_gap_px}
                    onChange={(e) =>
                      onPatchTypography({
                        page_gap_px: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[var(--hr-accent)]"
                  />
                </div>
              )}
            </div>

            {/* Alignment & Direction */}
            <div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onPatchTypography({ text_align: "left" })}
                  className="flex items-center justify-center gap-1 rounded border py-1 text-[11px]"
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
                  className="flex items-center justify-center gap-1 rounded border py-1 text-[11px]"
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
                ).map((dir) => (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => onPatchTypography({ direction: dir.id })}
                    className="rounded border py-1 text-[10px] font-medium"
                    style={{
                      backgroundColor:
                        typography.direction === dir.id
                          ? "var(--hr-selected)"
                          : "var(--hr-bg)",
                      borderColor:
                        typography.direction === dir.id
                          ? "var(--hr-accent)"
                          : "var(--hr-border)",
                      color:
                        typography.direction === dir.id
                          ? "var(--hr-accent)"
                          : "var(--hr-text-muted)",
                    }}
                  >
                    {dir.label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === "aids" && (
          <>
            {/* Quick Speed Reading & Auto-Scroll Launchers */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onOpenRsvp}
                className="flex items-center justify-center gap-1 rounded border py-2 text-[11px] font-medium"
                style={{
                  backgroundColor: "var(--hr-selected)",
                  borderColor: "var(--hr-accent)",
                  color: "var(--hr-accent)",
                }}
              >
                <Zap className="h-3.5 w-3.5" />
                <span>Baca Cepat RSVP</span>
              </button>
              <button
                type="button"
                onClick={onToggleAutoScroll}
                className="flex items-center justify-center gap-1 rounded border py-2 text-[11px] font-medium"
                style={{
                  backgroundColor: autoScrollActive
                    ? "var(--hr-selected)"
                    : "var(--hr-bg)",
                  borderColor: autoScrollActive
                    ? "var(--hr-accent)"
                    : "var(--hr-border)",
                  color: autoScrollActive
                    ? "var(--hr-accent)"
                    : "var(--hr-text-muted)",
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {autoScrollActive ? "Hentikan Gulir" : "Auto-Scroll"}
                </span>
              </button>
            </div>

            {autoScrollActive && (
              <div>
                <div className="mb-0.5 flex justify-between text-[10px]">
                  <span style={{ color: "var(--hr-text-faint)" }}>
                    KECEPATAN GULIR
                  </span>
                  <span className="font-mono-hr">
                    {typography.auto_scroll_speed} px/d
                  </span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={180}
                  step={4}
                  value={typography.auto_scroll_speed}
                  onChange={(e) =>
                    onPatchTypography({
                      auto_scroll_speed: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[var(--hr-accent)]"
                />
              </div>
            )}

            {/* Toggle Controls */}
            <div
              className="space-y-2 rounded border p-2.5"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
            >
              <label className="flex cursor-pointer items-center justify-between">
                <span>Bionic Reading (Fiksasi Awal Kata)</span>
                <input
                  type="checkbox"
                  checked={typography.bionic_reading}
                  onChange={(e) =>
                    onPatchTypography({ bionic_reading: e.target.checked })
                  }
                  className="accent-[var(--hr-accent)]"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between">
                <span>Fokus Paragraf (Redupkan Lainnya)</span>
                <input
                  type="checkbox"
                  checked={typography.paragraph_focus}
                  onChange={(e) =>
                    onPatchTypography({
                      paragraph_focus: e.target.checked,
                      ...(e.target.checked
                        ? {}
                        : { paragraph_focus_zen_card: false }),
                    })
                  }
                  className="accent-[var(--hr-accent)]"
                />
              </label>

              {typography.paragraph_focus && (
                <label
                  className="flex cursor-pointer items-center justify-between border-t pt-2 pl-2 text-[11px]"
                  style={{
                    borderColor: "var(--hr-border-subtle)",
                    color: "var(--hr-text-muted)",
                  }}
                >
                  <span>Mode Kartu Zen (Paragraf Terpusat)</span>
                  <input
                    type="checkbox"
                    checked={Boolean(typography.paragraph_focus_zen_card)}
                    onChange={(e) =>
                      onPatchTypography({
                        paragraph_focus_zen_card: e.target.checked,
                      })
                    }
                    className="accent-[var(--hr-accent)]"
                  />
                </label>
              )}

              <label className="flex cursor-pointer items-center justify-between">
                <span>Penggaris Baca (Reading Ruler)</span>
                <input
                  type="checkbox"
                  checked={typography.reading_ruler}
                  onChange={(e) =>
                    onPatchTypography({ reading_ruler: e.target.checked })
                  }
                  className="accent-[var(--hr-accent)]"
                />
              </label>

              {typography.reading_ruler && (
                <div
                  className="space-y-1.5 border-t pt-2"
                  style={{ borderColor: "var(--hr-border-subtle)" }}
                >
                  <div className="grid grid-cols-2 gap-1">
                    {(["stepped", "pointer"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          onPatchTypography({ reading_ruler_mode: m })
                        }
                        className="rounded border py-1 text-[10px]"
                        style={{
                          backgroundColor:
                            typography.reading_ruler_mode === m
                              ? "var(--hr-selected)"
                              : "var(--hr-surface)",
                          borderColor:
                            typography.reading_ruler_mode === m
                              ? "var(--hr-accent)"
                              : "var(--hr-border)",
                          color:
                            typography.reading_ruler_mode === m
                              ? "var(--hr-accent)"
                              : "var(--hr-text-muted)",
                        }}
                      >
                        {m === "stepped" ? "Baris per Baris" : "Ikuti Kursor"}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 text-[10px]">
                    <span style={{ color: "var(--hr-text-faint)" }}>Gelap</span>
                    <input
                      type="range"
                      min={0.15}
                      max={0.8}
                      step={0.05}
                      value={typography.reading_ruler_opacity}
                      onChange={(e) =>
                        onPatchTypography({
                          reading_ruler_opacity: Number(e.target.value),
                        })
                      }
                      className="flex-1 accent-[var(--hr-accent)]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Text Coloring (Semantic Token Highlighting + Custom Word Groups) */}
            <div
              className="space-y-2 rounded border p-2.5"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
            >
              <label className="flex cursor-pointer items-center justify-between font-medium">
                <span>Pewarnaan Semantik Teks</span>
                <input
                  type="checkbox"
                  checked={typography.text_color.enabled}
                  onChange={(e) =>
                    onPatchTypography({
                      text_color: {
                        ...typography.text_color,
                        enabled: e.target.checked,
                      },
                    })
                  }
                  className="accent-[var(--hr-accent)]"
                />
              </label>

              {typography.text_color.enabled && (
                <>
                  <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                    {(
                      [
                        ["quoted", "Dialog / Kutipan"],
                        ["bracketed", "Dalam Kurung"],
                        ["number", "Angka"],
                        ["latin", "Kata Latin (CJK)"],
                        ["punctuation", "Tanda Baca"],
                        ["symbol", "Simbol"],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center gap-1.5"
                      >
                        <input
                          type="checkbox"
                          checked={typography.text_color[key]}
                          onChange={(e) =>
                            onPatchTypography({
                              text_color: {
                                ...typography.text_color,
                                [key]: e.target.checked,
                              },
                            })
                          }
                          className="accent-[var(--hr-accent)]"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>

                  {/* Custom Word Groups Builder */}
                  <div
                    className="space-y-1.5 border-t pt-2"
                    style={{ borderColor: "var(--hr-border-subtle)" }}
                  >
                    <div
                      className="text-[10px] font-semibold uppercase"
                      style={{ color: "var(--hr-text-faint)" }}
                    >
                      Grup Kata Kustom (Karakter / Istilah)
                    </div>
                    <input
                      value={wgLabel}
                      onChange={(e) => setWgLabel(e.target.value)}
                      placeholder="Label grup (mis. Tokoh Utama)"
                      className="w-full rounded border px-2 py-1 text-[11px] outline-none"
                      style={{
                        backgroundColor: "var(--hr-surface)",
                        borderColor: "var(--hr-border)",
                        color: "var(--hr-text)",
                      }}
                    />
                    <input
                      value={wgWords}
                      onChange={(e) => setWgWords(e.target.value)}
                      placeholder="Kata dipisah koma (mis. Sherlock, Watson)"
                      className="w-full rounded border px-2 py-1 text-[11px] outline-none"
                      style={{
                        backgroundColor: "var(--hr-surface)",
                        borderColor: "var(--hr-border)",
                        color: "var(--hr-text)",
                      }}
                    />
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex flex-wrap gap-1">
                        {WORD_GROUP_PALETTE.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setWgColor(hex)}
                            title={hex}
                            className="h-4 w-4 rounded-full border"
                            style={{
                              backgroundColor: hex,
                              borderColor:
                                wgColor === hex
                                  ? "var(--hr-text)"
                                  : "transparent",
                              transform:
                                wgColor === hex ? "scale(1.15)" : "none",
                            }}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <label className="flex cursor-pointer items-center gap-1">
                        <input
                          type="checkbox"
                          checked={wgWholeWord}
                          onChange={(e) => setWgWholeWord(e.target.checked)}
                          className="accent-[var(--hr-accent)]"
                        />
                        <span>Kata Utuh</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleAddWordGroup}
                        disabled={!wgWords.trim()}
                        className="rounded border px-2 py-0.5 font-medium disabled:opacity-40"
                        style={{
                          backgroundColor: "var(--hr-selected)",
                          borderColor: "var(--hr-accent)",
                          color: "var(--hr-accent)",
                        }}
                      >
                        + Tambah
                      </button>
                    </div>

                    {(typography.text_color.word_groups?.length ?? 0) > 0 && (
                      <div className="space-y-1 pt-1">
                        {typography.text_color.word_groups.map((grp) => (
                          <div
                            key={grp.id}
                            className="flex items-center justify-between gap-1.5 rounded border px-1.5 py-1 text-[10px]"
                            style={{
                              backgroundColor: "var(--hr-surface)",
                              borderColor: "var(--hr-border-subtle)",
                            }}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={grp.enabled}
                                onChange={(e) =>
                                  handleToggleWordGroup(
                                    grp.id,
                                    e.target.checked,
                                  )
                                }
                                className="accent-[var(--hr-accent)]"
                              />
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: grp.color_hex }}
                              />
                              <div className="min-w-0 flex-1 truncate">
                                <span className="font-medium">{grp.label}</span>
                                <span
                                  className="ml-1"
                                  style={{ color: "var(--hr-text-faint)" }}
                                >
                                  ({grp.words.join(", ")})
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteWordGroup(grp.id)}
                              className="rounded p-0.5 hover:opacity-80"
                              style={{ color: "var(--hr-red)" }}
                              title="Hapus Grup"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Chinese S2T / T2S Converter & Selection Action */}
            <div className="space-y-2">
              <div>
                <div
                  className="mb-1 text-[10px] font-semibold uppercase"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  Konversi Aksara Tionghoa (OpenCC)
                </div>
                <select
                  value={typography.zh_convert}
                  onChange={(e) =>
                    onPatchTypography({
                      zh_convert: e.target
                        .value as ReaderTypography["zh_convert"],
                    })
                  }
                  className="w-full rounded border px-2 py-1 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--hr-bg)",
                    borderColor: "var(--hr-border)",
                    color: "var(--hr-text)",
                  }}
                >
                  <option value="none">Nonaktif</option>
                  <option value="s2t">Sederhana → Tradisional (S2T)</option>
                  <option value="t2s">Tradisional → Sederhana (T2S)</option>
                  <option value="s2tw">Sederhana → Taiwan (S2TW)</option>
                  <option value="s2twp">
                    Sederhana → Tradisional Taiwan Frasa (S2TWP)
                  </option>
                  <option value="s2hk">Sederhana → Hong Kong (S2HK)</option>
                </select>
              </div>

              <div>
                <div
                  className="mb-1 text-[10px] font-semibold uppercase"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  Aksi Cepat Saat Seleksi Teks
                </div>
                <select
                  value={typography.select_action}
                  onChange={(e) =>
                    onPatchTypography({
                      select_action: e.target
                        .value as ReaderTypography["select_action"],
                    })
                  }
                  className="w-full rounded border px-2 py-1 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--hr-bg)",
                    borderColor: "var(--hr-border)",
                    color: "var(--hr-text)",
                  }}
                >
                  <option value="popover">Tampilkan Popover Aksi</option>
                  <option value="highlight">Langsung Sorot Kuning</option>
                  <option value="note">Langsung Buka Editor Catatan</option>
                  <option value="copy">Langsung Salin ke Clipboard</option>
                  <option value="search">Langsung Cari di Web</option>
                </select>
              </div>
            </div>
          </>
        )}

        {tab === "rules" && (
          <>
            <form
              onSubmit={(e) => void handleAddRule(e)}
              className="space-y-2 rounded border p-2.5"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
              }}
            >
              <div
                className="text-[10px] font-semibold uppercase"
                style={{ color: "var(--hr-text-faint)" }}
              >
                Tambah Aturan Teks (Ganti / Hapus / Sorot)
              </div>
              <input
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                placeholder="Nama aturan (opsional)"
                className="w-full rounded border px-2 py-1 text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--hr-surface)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text)",
                }}
              />
              <input
                value={rulePattern}
                onChange={(e) => setRulePattern(e.target.value)}
                placeholder="Pola teks atau Regex..."
                className="w-full rounded border px-2 py-1 text-[11px] outline-none"
                style={{
                  backgroundColor: "var(--hr-surface)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text)",
                }}
              />
              <div className="grid grid-cols-3 gap-1">
                {(["replace", "delete", "highlight"] as const).map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => setRuleAction(act)}
                    className="rounded border py-1 text-[10px]"
                    style={{
                      backgroundColor:
                        ruleAction === act
                          ? "var(--hr-selected)"
                          : "var(--hr-surface)",
                      borderColor:
                        ruleAction === act
                          ? "var(--hr-accent)"
                          : "var(--hr-border)",
                      color:
                        ruleAction === act
                          ? "var(--hr-accent)"
                          : "var(--hr-text-muted)",
                    }}
                  >
                    {act === "replace"
                      ? "Ganti"
                      : act === "delete"
                        ? "Sembunyi"
                        : "Sorot"}
                  </button>
                ))}
              </div>
              {ruleAction === "replace" && (
                <input
                  value={ruleReplacement}
                  onChange={(e) => setRuleReplacement(e.target.value)}
                  placeholder="Teks pengganti..."
                  className="w-full rounded border px-2 py-1 text-[11px] outline-none"
                  style={{
                    backgroundColor: "var(--hr-surface)",
                    borderColor: "var(--hr-border)",
                    color: "var(--hr-text)",
                  }}
                />
              )}
              {ruleAction === "highlight" && (
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <div className="flex items-center gap-1">
                    {RULE_HIGHLIGHT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setRuleHighlightColor(hex)}
                        title={hex}
                        className="h-4 w-4 rounded-full border"
                        style={{
                          backgroundColor: hex,
                          borderColor:
                            ruleHighlightColor === hex
                              ? "var(--hr-accent)"
                              : "var(--hr-border)",
                          transform:
                            ruleHighlightColor === hex ? "scale(1.15)" : "none",
                        }}
                      />
                    ))}
                  </div>
                  <input
                    type="color"
                    value={ruleHighlightColor}
                    onChange={(e) => setRuleHighlightColor(e.target.value)}
                    title="Pilih warna sorotan kustom"
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={ruleRegex}
                    onChange={(e) => setRuleRegex(e.target.checked)}
                    className="accent-[var(--hr-accent)]"
                  />
                  <span>Regex</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={ruleCaseSensitive}
                    onChange={(e) => setRuleCaseSensitive(e.target.checked)}
                    className="accent-[var(--hr-accent)]"
                  />
                  <span>Peka Kapital</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={ruleBookOnly}
                    onChange={(e) => setRuleBookOnly(e.target.checked)}
                    className="accent-[var(--hr-accent)]"
                  />
                  <span>Buku Ini</span>
                </label>
              </div>
              <button
                type="submit"
                className="w-full rounded border py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: "var(--hr-selected)",
                  borderColor: "var(--hr-accent)",
                  color: "var(--hr-accent)",
                }}
              >
                Simpan Aturan
              </button>
            </form>

            <div className="space-y-1.5">
              {textRules.length === 0 ? (
                <div
                  className="py-4 text-center text-[11px]"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  Belum ada aturan teks aktif.
                </div>
              ) : (
                textRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-2 rounded border p-2 text-[11px]"
                    style={{
                      backgroundColor: "var(--hr-bg)",
                      borderColor: "var(--hr-border)",
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) =>
                            void onUpsertTextRule({
                              ...rule,
                              enabled: e.target.checked,
                              updated_at: new Date().toISOString(),
                            })
                          }
                          className="accent-[var(--hr-accent)]"
                        />
                        {rule.action === "highlight" && (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full border"
                            style={{
                              backgroundColor:
                                rule.highlight_color || "#FEF3CD",
                              borderColor: "var(--hr-border)",
                            }}
                          />
                        )}
                        <span className="truncate font-medium">
                          {rule.name}
                        </span>
                        {rule.case_sensitive && (
                          <span
                            className="font-mono-hr shrink-0 rounded border px-1 text-[9px]"
                            style={{
                              borderColor: "var(--hr-border)",
                              color: "var(--hr-text-faint)",
                            }}
                            title="Peka Huruf Kapital"
                          >
                            Aa
                          </span>
                        )}
                      </div>
                      <div
                        className="font-mono-hr truncate text-[10px]"
                        style={{ color: "var(--hr-text-faint)" }}
                      >
                        {rule.pattern}
                        {rule.action === "replace"
                          ? ` → ${rule.replacement}`
                          : ` [${rule.action}]`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteTextRule(rule.id)}
                      className="rounded p-1 hover:opacity-80"
                      style={{ color: "var(--hr-red)" }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
