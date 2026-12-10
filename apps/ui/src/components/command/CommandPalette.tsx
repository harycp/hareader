import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Cloud,
  Highlighter,
  Moon,
  Palette,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { useHareadStore } from "../../store/useHareadStore";

interface CommandItem {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setActiveNav,
    setTheme,
    toggleSidebar,
  } = useHareadStore();
  const [filter, setFilter] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  const commands = useMemo<CommandItem[]>(
    () => [
      {
        id: "nav-books",
        label: "Buka Pustaka (All Books)",
        category: "Navigasi",
        shortcut: "G B",
        icon: <BookOpen className="h-3.5 w-3.5" />,
        run: () => setActiveNav("all"),
      },
      {
        id: "nav-notes",
        label: "Buka Highlights & Notes",
        category: "Navigasi",
        shortcut: "G N",
        icon: <Highlighter className="h-3.5 w-3.5" />,
        run: () => setActiveNav("notes"),
      },
      {
        id: "nav-sync",
        label: "Cloud Sync & Infrastructure (PostgreSQL / Cloudinary / R2)",
        category: "Cloud",
        icon: <Cloud className="h-3.5 w-3.5" />,
        run: () => setActiveNav("sync"),
      },
      {
        id: "nav-settings",
        label: "Buka Pengaturan (Settings)",
        category: "Sistem",
        shortcut: "Ctrl+,",
        icon: <Settings className="h-3.5 w-3.5" />,
        run: () => setActiveNav("settings"),
      },
      {
        id: "theme-dark",
        label: "Theme: Obsidian Dark",
        category: "Tema",
        icon: <Moon className="h-3.5 w-3.5" />,
        run: () => setTheme("obsidian_dark"),
      },
      {
        id: "theme-light",
        label: "Theme: Paper Light",
        category: "Tema",
        icon: <Sun className="h-3.5 w-3.5" />,
        run: () => setTheme("paper_light"),
      },
      {
        id: "theme-sepia",
        label: "Theme: Warm Sepia (Reading)",
        category: "Tema",
        icon: <Palette className="h-3.5 w-3.5" />,
        run: () => setTheme("warm_sepia"),
      },
      {
        id: "toggle-sidebar",
        label: "Toggle Dock Sidebar",
        category: "Workspace",
        shortcut: "Ctrl+B",
        icon: <BookOpen className="h-3.5 w-3.5" />,
        run: () => toggleSidebar(),
      },
    ],
    [setActiveNav, setTheme, toggleSidebar],
  );

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q),
    );
  }, [commands, filter]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [filter, commandPaletteOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (!commandPaletteOpen) return;

      if (e.key === "Escape") {
        setCommandPaletteOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) =>
          Math.min(i + 1, Math.max(filtered.length - 1, 0)),
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter" && filtered[selectedIdx]) {
        e.preventDefault();
        filtered[selectedIdx].run();
        setCommandPaletteOpen(false);
        setFilter("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    commandPaletteOpen,
    filtered,
    selectedIdx,
    setCommandPaletteOpen,
    toggleSidebar,
  ]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-20"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-md border"
        style={{
          backgroundColor: "var(--hr-elevated)",
          borderColor: "var(--hr-border)",
          boxShadow: "var(--hr-shadow)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2 border-b px-3 py-2.5"
          style={{ borderColor: "var(--hr-border)" }}
        >
          <Search
            className="h-4 w-4"
            style={{ color: "var(--hr-text-muted)" }}
          />
          <input
            autoFocus
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Ketik perintah, tema, atau navigasi cepat..."
            className="w-full bg-transparent text-[13px] outline-none"
            style={{ color: "var(--hr-text)" }}
          />
          <kbd
            className="font-mono-hr rounded border px-1.5 py-0.5 text-[10px]"
            style={{
              borderColor: "var(--hr-border)",
              color: "var(--hr-text-muted)",
            }}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div
              className="px-3 py-6 text-center text-xs"
              style={{ color: "var(--hr-text-muted)" }}
            >
              Tidak ada perintah yang cocok.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => {
                    item.run();
                    setCommandPaletteOpen(false);
                    setFilter("");
                  }}
                  className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-[13px] transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--hr-selected)"
                      : "transparent",
                    color: active ? "var(--hr-accent)" : "var(--hr-text)",
                  }}
                >
                  <span className="flex items-center gap-2">
                    <span style={{ color: "var(--hr-text-muted)" }}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span
                      className="text-[11px]"
                      style={{ color: "var(--hr-text-faint)" }}
                    >
                      {item.category}
                    </span>
                    {item.shortcut && (
                      <kbd
                        className="font-mono-hr rounded border px-1 py-0.5 text-[10px]"
                        style={{
                          borderColor: "var(--hr-border)",
                          color: "var(--hr-text-muted)",
                        }}
                      >
                        {item.shortcut}
                      </kbd>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
