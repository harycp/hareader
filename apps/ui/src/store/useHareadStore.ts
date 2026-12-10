import { create } from "zustand";
import {
  type AiProviderPreset,
  type AppInfo,
  type AppTheme,
  type Book,
  type Shelf,
  getAppInfo,
  listBooks,
  listFreeAiPresets,
  listShelves,
  searchBooks,
} from "../lib/tauri";

export type NavSection =
  | "all"
  | "recent"
  | "favorites"
  | "notes"
  | "stats"
  | "sync"
  | "settings"
  | "trash";

interface HareadState {
  theme: AppTheme;
  activeNav: NavSection;
  sidebarOpen: boolean;
  viewMode: "grid" | "list";
  commandPaletteOpen: boolean;
  searchQuery: string;
  appInfo: AppInfo | null;
  books: Book[];
  shelves: Shelf[];
  aiPresets: AiProviderPreset[];
  loading: boolean;

  setTheme: (theme: AppTheme) => void;
  cycleTheme: () => void;
  setActiveNav: (nav: NavSection) => void;
  toggleSidebar: () => void;
  setViewMode: (mode: "grid" | "list") => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setSearchQuery: (q: string) => Promise<void>;
  bootstrap: () => Promise<void>;
}

const THEME_ORDER: AppTheme[] = ["obsidian_dark", "paper_light", "warm_sepia"];

export const useHareadStore = create<HareadState>((set, get) => ({
  theme: "obsidian_dark",
  activeNav: "all",
  sidebarOpen: true,
  viewMode: "grid",
  commandPaletteOpen: false,
  searchQuery: "",
  appInfo: null,
  books: [],
  shelves: [],
  aiPresets: [],
  loading: false,

  setTheme: (theme) => {
    document.documentElement.setAttribute("data-theme", theme);
    set({ theme });
  },

  cycleTheme: () => {
    const idx = THEME_ORDER.indexOf(get().theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    get().setTheme(next);
  },

  setActiveNav: (activeNav) => set({ activeNav }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setViewMode: (viewMode) => set({ viewMode }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),

  setSearchQuery: async (q) => {
    set({ searchQuery: q });
    const results = q.trim() ? await searchBooks(q) : await listBooks(false);
    set({ books: results });
  },

  bootstrap: async () => {
    set({ loading: true });
    try {
      const [appInfo, books, shelves, aiPresets] = await Promise.all([
        getAppInfo(),
        listBooks(false),
        listShelves(),
        listFreeAiPresets(),
      ]);
      document.documentElement.setAttribute("data-theme", get().theme);
      set({ appInfo, books, shelves, aiPresets, loading: false });
    } catch {
      set({ loading: false });
    }
  },
}));
