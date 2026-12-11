import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  Download,
  Globe,
  History,
  Package,
  RotateCcw,
  Save,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import {
  type AppInfo,
  type AppTheme,
  type CustomFont,
  type HdzInspectReport,
  type SnapshotInfo,
  type UserSettings,
  createSnapshot,
  deleteCustomFont,
  deleteSnapshot,
  exportAnnotations,
  exportFullBackup,
  importBookHdzPath,
  listSnapshots,
  pickAndImportAnnotations,
  pickAndImportFont,
  pickAndInspectHdz,
  pickAndRestoreFullBackup,
  restoreSnapshot,
} from "../../lib/tauri";

interface SettingsPanelProps {
  theme: AppTheme;
  settings: UserSettings;
  appInfo: AppInfo | null;
  customFonts: CustomFont[];
  onSetTheme: (theme: AppTheme) => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onRefreshFonts: () => Promise<void>;
  onRefreshLibrary: () => Promise<void>;
  onStatus: (msg: string) => void;
}

const WEB_SEARCH_PRESETS = [
  { label: "Google", url: "https://www.google.com/search?q={query}" },
  { label: "DuckDuckGo", url: "https://duckduckgo.com/?q={query}" },
  { label: "Bing", url: "https://www.bing.com/search?q={query}" },
  {
    label: "Wikipedia (ID)",
    url: "https://id.wikipedia.org/w/index.php?search={query}",
  },
  {
    label: "Wikipedia (EN)",
    url: "https://en.wikipedia.org/w/index.php?search={query}",
  },
  { label: "Kagi", url: "https://kagi.com/search?q={query}" },
];

function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsPanel({
  theme,
  settings,
  appInfo,
  customFonts,
  onSetTheme,
  onUpdateSettings,
  onRefreshFonts,
  onRefreshLibrary,
  onStatus,
}: SettingsPanelProps) {
  const [snapshots, setSnapshots] = useState<SnapshotInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [appCssDraft, setAppCssDraft] = useState(settings.custom_app_css);
  const [bookCssDraft, setBookCssDraft] = useState(settings.custom_book_css);
  const [searchUrlDraft, setSearchUrlDraft] = useState(
    settings.web_search_url || "https://www.google.com/search?q={query}",
  );
  const [exportFmt, setExportFmt] = useState<
    "md" | "csv" | "json" | "txt" | "html" | "pdf"
  >("md");
  const [pendingHdzConflict, setPendingHdzConflict] =
    useState<HdzInspectReport | null>(null);

  useEffect(() => {
    setAppCssDraft(settings.custom_app_css);
    setBookCssDraft(settings.custom_book_css);
    setSearchUrlDraft(
      settings.web_search_url || "https://www.google.com/search?q={query}",
    );
  }, [
    settings.custom_app_css,
    settings.custom_book_css,
    settings.web_search_url,
  ]);

  const loadSnapshots = useCallback(async () => {
    const list = await listSnapshots();
    setSnapshots(list);
  }, []);

  useEffect(() => {
    void loadSnapshots();
  }, [loadSnapshots]);

  const handleCreateSnapshot = async () => {
    setBusy(true);
    try {
      const snap = await createSnapshot();
      if (snap) {
        onStatus(`Snapshot lokal dibuat: ${snap.file_name}`);
        await loadSnapshots();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreSnapshot = async (fileName: string) => {
    if (
      !window.confirm(
        `Pulihkan database dari snapshot ${fileName}? Snapshot pengaman otomatis akan dibuat terlebih dahulu.`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await restoreSnapshot(fileName);
      await Promise.all([
        loadSnapshots(),
        onRefreshLibrary(),
        onRefreshFonts(),
      ]);
      onStatus(`Database dipulihkan dari snapshot ${fileName}.`);
    } catch (err) {
      onStatus(`Gagal memulihkan snapshot: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSnapshot = async (fileName: string) => {
    await deleteSnapshot(fileName);
    await loadSnapshots();
    onStatus(`Snapshot ${fileName} dihapus.`);
  };

  const handleImportFont = async () => {
    setBusy(true);
    try {
      const added = await pickAndImportFont();
      if (added) {
        await onRefreshFonts();
        onStatus(`Font "${added.family_name}" berhasil diimpor ke LocalVault.`);
      }
    } catch (err) {
      onStatus(`Gagal impor font: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteFont = async (font: CustomFont) => {
    await deleteCustomFont(font.id);
    await onRefreshFonts();
    onStatus(`Font "${font.family_name}" dihapus.`);
  };

  const handleExportAllAnnotations = async () => {
    setBusy(true);
    try {
      const count = await exportAnnotations(exportFmt, null, false);
      if (count !== null) {
        onStatus(`${count} catatan diekspor ke ${exportFmt.toUpperCase()}.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleImportAnnotations = async () => {
    setBusy(true);
    try {
      const rep = await pickAndImportAnnotations();
      if (rep) {
        onStatus(
          `Impor catatan: ${rep.imported_notes} masuk, ${rep.skipped_duplicates} duplikat dilewati.`,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const executeHdzImport = async (
    sourcePath: string,
    policy: "merge" | "skip",
  ) => {
    setBusy(true);
    try {
      const rep = await importBookHdzPath(sourcePath, policy);
      setPendingHdzConflict(null);
      if (rep.skipped_book) {
        onStatus("Impor paket .hdz dilewati (buku duplikat dipertahankan).");
        return;
      }
      await onRefreshLibrary();
      onStatus(
        `Paket .hdz berhasil diimpor (${rep.imported_notes} catatan, ${rep.imported_bookmarks} bookmark, ${rep.imported_vocab} kosakata).`,
      );
    } catch (err) {
      onStatus(`Gagal impor .hdz: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleImportHdz = async () => {
    setBusy(true);
    try {
      const inspected = await pickAndInspectHdz();
      if (!inspected) return;
      if (inspected.existing_book_id) {
        setPendingHdzConflict(inspected);
        return;
      }
      await executeHdzImport(inspected.source_path, "merge");
    } catch (err) {
      onStatus(`Gagal memeriksa .hdz: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleFullBackup = async () => {
    setBusy(true);
    try {
      const bytes = await exportFullBackup();
      if (bytes !== null) {
        onStatus(`Full Vault Backup disimpan (${formatBytes(bytes)}).`);
      }
    } catch (err) {
      onStatus(`Gagal membuat backup penuh: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFullBackup = async () => {
    if (
      !window.confirm(
        "Pulihkan seluruh LocalVault dari arsip backup ZIP? Data saat ini akan digantikan setelah snapshot pengaman dibuat.",
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const ok = await pickAndRestoreFullBackup();
      if (ok) {
        await Promise.all([
          loadSnapshots(),
          onRefreshLibrary(),
          onRefreshFonts(),
        ]);
        onStatus("Full Vault Backup berhasil dipulihkan.");
      }
    } catch (err) {
      onStatus(`Gagal memulihkan Full Backup: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8 text-xs">
      <h1 className="text-base font-semibold">
        Pengaturan & Portabilitas haread
      </h1>

      {/* 1. Workspace Theme, Reading Goal & Web Search Engine */}
      <section
        className="space-y-4 rounded-md border p-4"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-semibold">Tema Antarmuka</div>
            <div style={{ color: "var(--hr-text-muted)" }}>
              Tersimpan otomatis di SQLite lokal.
            </div>
          </div>
          <div className="flex gap-1.5">
            {(
              [
                { id: "obsidian_dark", label: "Obsidian Dark" },
                { id: "paper_light", label: "Paper Light" },
                { id: "warm_sepia", label: "Warm Sepia" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSetTheme(opt.id)}
                className="rounded border px-2.5 py-1 text-[11px]"
                style={{
                  backgroundColor:
                    theme === opt.id ? "var(--hr-selected)" : "var(--hr-bg)",
                  borderColor:
                    theme === opt.id ? "var(--hr-accent)" : "var(--hr-border)",
                  color:
                    theme === opt.id
                      ? "var(--hr-accent)"
                      : "var(--hr-text-muted)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"
          style={{ borderColor: "var(--hr-border-subtle)" }}
        >
          <div>
            <div className="font-semibold">Target Baca Harian</div>
            <div style={{ color: "var(--hr-text-muted)" }}>
              Digunakan pada cincin progres di Dashboard Statistik.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={5}
              max={600}
              step={5}
              value={settings.daily_goal_minutes}
              onChange={(e) =>
                onUpdateSettings({
                  daily_goal_minutes: Math.max(5, Number(e.target.value) || 30),
                })
              }
              className="font-mono-hr w-20 rounded border px-2 py-1 text-right outline-none"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
                color: "var(--hr-text)",
              }}
            />
            <span style={{ color: "var(--hr-text-muted)" }}>menit / hari</span>
          </div>
        </div>

        {/* Configurable Web Search Engine */}
        <div
          className="space-y-2 border-t pt-3"
          style={{ borderColor: "var(--hr-border-subtle)" }}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <Globe
              className="h-3.5 w-3.5"
              style={{ color: "var(--hr-accent)" }}
            />
            <span>Mesin Pencari Web (Aksi Seleksi)</span>
          </div>
          <div className="flex flex-wrap gap-1">
            {WEB_SEARCH_PRESETS.map((preset) => {
              const active = searchUrlDraft === preset.url;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSearchUrlDraft(preset.url);
                    onUpdateSettings({ web_search_url: preset.url });
                    onStatus(`Mesin pencari web diatur ke ${preset.label}.`);
                  }}
                  className="rounded border px-2 py-0.5 text-[10px]"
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
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="flex gap-1.5">
            <input
              value={searchUrlDraft}
              onChange={(e) => setSearchUrlDraft(e.target.value)}
              placeholder="https://www.google.com/search?q={query}"
              className="font-mono-hr flex-1 rounded border px-2.5 py-1 text-[11px] outline-none"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
                color: "var(--hr-text)",
              }}
            />
            <button
              type="button"
              onClick={() => {
                const trimmed = searchUrlDraft.trim();
                if (!trimmed) return;
                onUpdateSettings({ web_search_url: trimmed });
                onStatus("URL mesin pencari web disimpan.");
              }}
              className="rounded border px-2.5 py-1 text-[11px]"
              style={{
                backgroundColor: "var(--hr-selected)",
                borderColor: "var(--hr-accent)",
                color: "var(--hr-accent)",
              }}
            >
              Simpan
            </button>
          </div>
        </div>

        <div
          className="border-t pt-3"
          style={{ borderColor: "var(--hr-border-subtle)" }}
        >
          <div className="font-semibold">Lokasi LocalVault</div>
          <code
            className="font-mono-hr mt-1 block rounded border px-2.5 py-1.5 text-[11px]"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-text-muted)",
            }}
          >
            {appInfo?.vault_path ?? "..."}
          </code>
        </div>
      </section>

      {/* 2. Data Portability: 6-Format Annotations, .hdz Packages, Full Vault Backup */}
      <section
        className="space-y-3 rounded-md border p-4"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex items-center gap-1.5 font-semibold">
          <Package className="h-4 w-4" style={{ color: "var(--hr-accent)" }} />
          <span>Portabilitas Data, Paket .hdz & Backup Penuh</span>
        </div>

        {/* .hdz MD5 Duplicate Conflict Choice Banner */}
        {pendingHdzConflict && (
          <div
            className="space-y-2 rounded-md border p-3"
            style={{
              backgroundColor: "var(--hr-elevated)",
              borderColor: "var(--hr-amber)",
            }}
          >
            <div className="font-semibold" style={{ color: "var(--hr-amber)" }}>
              Buku Duplikat Terdeteksi di Perpustakaan (MD5 Sama)
            </div>
            <p
              className="text-[11px]"
              style={{ color: "var(--hr-text-muted)" }}
            >
              Paket <strong>{pendingHdzConflict.book_title}</strong> (
              {pendingHdzConflict.notes_count} catatan,{" "}
              {pendingHdzConflict.bookmarks_count} bookmark,{" "}
              {pendingHdzConflict.vocab_count} kosakata) cocok dengan buku{" "}
              <strong>{pendingHdzConflict.existing_book_title}</strong> yang
              sudah ada.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void executeHdzImport(pendingHdzConflict.source_path, "merge")
                }
                className="rounded border px-3 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: "var(--hr-selected)",
                  borderColor: "var(--hr-accent)",
                  color: "var(--hr-accent)",
                }}
              >
                Gabungkan (Merge Catatan & Gaya)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void executeHdzImport(pendingHdzConflict.source_path, "skip")
                }
                className="rounded border px-3 py-1 text-[11px]"
                style={{
                  backgroundColor: "var(--hr-bg)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text-muted)",
                }}
              >
                Lewati (Skip)
              </button>
              <button
                type="button"
                onClick={() => setPendingHdzConflict(null)}
                className="rounded border px-2.5 py-1 text-[11px]"
                style={{
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text-faint)",
                }}
              >
                Batal
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          <div
            className="space-y-2 rounded border p-3"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border-subtle)",
            }}
          >
            <div className="font-medium">Ekspor / Impor Catatan (6 Format)</div>
            <div className="flex flex-wrap gap-1">
              {(["md", "pdf", "html", "json", "csv", "txt"] as const).map(
                (f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setExportFmt(f)}
                    className="font-mono-hr rounded border px-2 py-0.5 text-[10px] uppercase"
                    style={{
                      backgroundColor:
                        exportFmt === f
                          ? "var(--hr-selected)"
                          : "var(--hr-surface)",
                      borderColor:
                        exportFmt === f
                          ? "var(--hr-accent)"
                          : "var(--hr-border)",
                      color:
                        exportFmt === f
                          ? "var(--hr-accent)"
                          : "var(--hr-text-muted)",
                    }}
                  >
                    {f}
                  </button>
                ),
              )}
            </div>
            <div className="flex gap-1.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExportAllAnnotations()}
                className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px]"
                style={{
                  backgroundColor: "var(--hr-selected)",
                  borderColor: "var(--hr-accent)",
                  color: "var(--hr-accent)",
                }}
              >
                <Download className="h-3 w-3" />
                <span>Ekspor {exportFmt.toUpperCase()}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleImportAnnotations()}
                className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px]"
                style={{
                  backgroundColor: "var(--hr-surface)",
                  borderColor: "var(--hr-border)",
                }}
              >
                <Upload className="h-3 w-3" />
                <span>Impor JSON/CSV</span>
              </button>
            </div>
          </div>

          <div
            className="space-y-2 rounded border p-3"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border-subtle)",
            }}
          >
            <div className="font-medium">
              Paket Buku Portabel (.hdz) & Vault ZIP
            </div>
            <p
              className="text-[11px]"
              style={{ color: "var(--hr-text-muted)" }}
            >
              Impor paket <code>.hdz</code> secara atomik (buku + cover +
              catatan + kosakata + tinta PDF + gaya), atau cadangkan seluruh
              LocalVault.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleImportHdz()}
                className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px]"
                style={{
                  backgroundColor: "var(--hr-selected)",
                  borderColor: "var(--hr-accent)",
                  color: "var(--hr-accent)",
                }}
              >
                <Upload className="h-3 w-3" />
                <span>Impor .hdz</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleFullBackup()}
                className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px]"
                style={{
                  backgroundColor: "var(--hr-surface)",
                  borderColor: "var(--hr-border)",
                }}
              >
                <Archive className="h-3 w-3" />
                <span>Backup Vault</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRestoreFullBackup()}
                className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px]"
                style={{
                  backgroundColor: "var(--hr-surface)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-amber)",
                }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>Pulihkan Vault</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Auto-Snapshots Manager (WAL-safe VACUUM INTO) */}
      <section
        className="space-y-3 rounded-md border p-4"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold">
            <History className="h-4 w-4" style={{ color: "var(--hr-green)" }} />
            <span>Auto-Snapshot Database (WAL-Safe)</span>
          </div>
          <div className="flex items-center gap-2">
            <label
              className="flex items-center gap-1.5 text-[11px]"
              style={{ color: "var(--hr-text-muted)" }}
            >
              <span>Batas Simpan:</span>
              <input
                type="number"
                min={3}
                max={90}
                value={settings.auto_snapshot_limit}
                onChange={(e) =>
                  onUpdateSettings({
                    auto_snapshot_limit: Math.max(
                      3,
                      Math.min(90, Number(e.target.value) || 30),
                    ),
                  })
                }
                className="font-mono-hr w-14 rounded border px-1.5 py-0.5 text-right outline-none"
                style={{
                  backgroundColor: "var(--hr-bg)",
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-text)",
                }}
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateSnapshot()}
              className="rounded border px-2.5 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: "var(--hr-selected)",
                borderColor: "var(--hr-accent)",
                color: "var(--hr-accent)",
              }}
            >
              Buat Snapshot Sekarang
            </button>
          </div>
        </div>

        {snapshots.length === 0 ? (
          <div style={{ color: "var(--hr-text-faint)" }}>
            Belum ada snapshot lokal. Snapshot harian dibuat otomatis saat
            aplikasi dijalankan.
          </div>
        ) : (
          <div className="max-h-48 space-y-1.5 overflow-y-auto">
            {snapshots.map((snap) => (
              <div
                key={snap.file_name}
                className="flex items-center justify-between rounded border px-3 py-1.5"
                style={{
                  backgroundColor: "var(--hr-bg)",
                  borderColor: "var(--hr-border-subtle)",
                }}
              >
                <div className="min-w-0">
                  <div className="font-mono-hr truncate text-[11px]">
                    {snap.file_name}
                  </div>
                  <div
                    className="text-[10px]"
                    style={{ color: "var(--hr-text-faint)" }}
                  >
                    {formatBytes(snap.size_bytes)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRestoreSnapshot(snap.file_name)}
                    className="flex items-center gap-1 rounded border px-2 py-0.5 text-[10px]"
                    style={{
                      borderColor: "var(--hr-border)",
                      color: "var(--hr-amber)",
                    }}
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Pulihkan</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteSnapshot(snap.file_name)}
                    className="rounded border p-1"
                    style={{
                      borderColor: "var(--hr-border)",
                      color: "var(--hr-red)",
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Custom Local Fonts Manager */}
      <section
        className="space-y-3 rounded-md border p-4"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold">
            <Type className="h-4 w-4" style={{ color: "var(--hr-purple)" }} />
            <span>Font Lokal Kustom (.ttf, .otf, .woff, .woff2)</span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleImportFont()}
            className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px]"
            style={{
              backgroundColor: "var(--hr-selected)",
              borderColor: "var(--hr-accent)",
              color: "var(--hr-accent)",
            }}
          >
            <Upload className="h-3 w-3" />
            <span>Impor Font</span>
          </button>
        </div>

        {customFonts.length === 0 ? (
          <div style={{ color: "var(--hr-text-faint)" }}>
            Belum ada font lokal kustom. Impor font untuk menggunakannya di
            seluruh buku (header biner font divalidasi otomatis).
          </div>
        ) : (
          <div className="space-y-1.5">
            {customFonts.map((font) => (
              <div
                key={font.id}
                className="flex items-center justify-between rounded border px-3 py-1.5"
                style={{
                  backgroundColor: "var(--hr-bg)",
                  borderColor: "var(--hr-border-subtle)",
                }}
              >
                <div>
                  <div className="font-medium">{font.family_name}</div>
                  <div
                    className="font-mono-hr text-[10px]"
                    style={{ color: "var(--hr-text-faint)" }}
                  >
                    {font.file_name} • {font.format.toUpperCase()} •{" "}
                    {formatBytes(font.file_size)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteFont(font)}
                  className="rounded border p-1"
                  style={{
                    borderColor: "var(--hr-border)",
                    color: "var(--hr-red)",
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Custom Global App CSS & Global Book CSS */}
      <section
        className="space-y-3 rounded-md border p-4"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <div className="flex items-center justify-between">
          <span className="font-semibold">
            CSS Kustom Global (Aplikasi & Buku)
          </span>
          <button
            type="button"
            onClick={() => {
              onUpdateSettings({
                custom_app_css: appCssDraft,
                custom_book_css: bookCssDraft,
              });
              onStatus("CSS Kustom Global diterapkan & disimpan.");
            }}
            className="flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: "var(--hr-selected)",
              borderColor: "var(--hr-accent)",
              color: "var(--hr-accent)",
            }}
          >
            <Save className="h-3 w-3" />
            <span>Terapkan CSS</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <div
              className="mb-1 text-[10px] font-semibold uppercase"
              style={{ color: "var(--hr-text-faint)" }}
            >
              CSS Global Buku (.hr-book-scope)
            </div>
            <textarea
              rows={5}
              value={bookCssDraft}
              onChange={(e) => setBookCssDraft(e.target.value)}
              placeholder=".hr-book-scope p { hyphens: auto; }"
              className="font-mono-hr w-full rounded border p-2 text-[11px] outline-none"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
                color: "var(--hr-text)",
              }}
            />
          </div>
          <div>
            <div
              className="mb-1 text-[10px] font-semibold uppercase"
              style={{ color: "var(--hr-text-faint)" }}
            >
              CSS Global Antarmuka Aplikasi
            </div>
            <textarea
              rows={5}
              value={appCssDraft}
              onChange={(e) => setAppCssDraft(e.target.value)}
              placeholder=":root { --hr-accent: #74ade8; }"
              className="font-mono-hr w-full rounded border p-2 text-[11px] outline-none"
              style={{
                backgroundColor: "var(--hr-bg)",
                borderColor: "var(--hr-border)",
                color: "var(--hr-text)",
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
