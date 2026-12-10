import { invoke } from "@tauri-apps/api/core";

export type AppTheme = "obsidian_dark" | "paper_light" | "warm_sepia";
export type ReaderViewMode = "single" | "double" | "scroll";
export type WritingDirection = "ltr" | "rtl" | "verticalrl";

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  vault_path: string;
  protocol_origin: string;
  engine: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  description?: string | null;
  md5: string;
  partial_md5?: string | null;
  format: string;
  publisher?: string | null;
  file_size: number;
  page_count: number;
  local_path?: string | null;
  cover_hash?: string | null;
  cover_url?: string | null;
  cover_public_id?: string | null;
  language?: string | null;
  isbn?: string | null;
  layout: "reflowable" | "fixed";
  is_favorite: boolean;
  is_pinned: boolean;
  added_at: string;
  last_opened_at?: string | null;
  updated_at: string;
  deleted_at?: string | null;
}

export interface BookMetadata {
  title: string;
  author: string;
  description?: string | null;
  publisher?: string | null;
  language?: string | null;
  isbn?: string | null;
  page_count: number;
  layout: "reflowable" | "fixed";
}

export interface TocNode {
  id: string;
  label: string;
  href: string;
  section_index?: number | null;
  children: TocNode[];
}

export interface SectionInfo {
  index: number;
  id: string;
  href: string;
  title?: string | null;
  byte_size: number;
}

export interface SectionPayload {
  index: number;
  href: string;
  html: string;
  base_path: string;
  scoped_css?: string[];
}

export interface BookSearchMatch {
  section_index: number;
  section_title: string;
  snippet: string;
  match_text: string;
  occurrence_in_section: number;
}

export interface ReadingProgress {
  book_id: string;
  user_id?: string | null;
  cfi?: string | null;
  xpath?: string | null;
  chapter_index: number;
  chapter_href?: string | null;
  chapter_title?: string | null;
  percentage: number;
  page: number;
  snippet_text?: string | null;
  device_id?: string | null;
  updated_at: string;
}

export interface OpenedBookSession {
  book: Book;
  metadata: BookMetadata;
  layout: "reflowable" | "fixed";
  toc: TocNode[];
  sections: SectionInfo[];
  progress?: ReadingProgress | null;
}

export interface Shelf {
  id: string;
  name: string;
  sort_order: number;
}

export interface ReaderTypography {
  font_family: string;
  font_size_px: number;
  line_height: number;
  letter_spacing_px: number;
  paragraph_spacing_px: number;
  margin_horizontal_px: number;
  margin_vertical_px: number;
  text_align: string;
  view_mode: ReaderViewMode;
  direction: WritingDirection;
  bionic_reading: boolean;
  reading_ruler: boolean;
}

export interface UserSettings {
  theme: AppTheme;
  locale: string;
  typography: ReaderTypography;
  auto_sync_enabled: boolean;
  auto_snapshot_limit: number;
  sidebar_collapsed: boolean;
  updated_at: string;
}

export interface AiProviderPreset {
  id: string;
  display_name: string;
  base_url: string;
  default_model: string;
  free_tier_note: string;
}

export const DEFAULT_TYPOGRAPHY: ReaderTypography = {
  font_family: "Literata, Georgia, Cambria, serif",
  font_size_px: 18,
  line_height: 1.75,
  letter_spacing_px: 0,
  paragraph_spacing_px: 14,
  margin_horizontal_px: 48,
  margin_vertical_px: 32,
  text_align: "left",
  view_mode: "single",
  direction: "ltr",
  bionic_reading: false,
  reading_ruler: false,
};

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: "obsidian_dark",
  locale: "id",
  typography: DEFAULT_TYPOGRAPHY,
  auto_sync_enabled: true,
  auto_snapshot_limit: 30,
  sidebar_collapsed: false,
  updated_at: new Date().toISOString(),
};

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function buildHareadUrl(protocolOrigin: string, path: string): string {
  const origin = protocolOrigin.replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/+/, "");
  return `${origin}/${cleanPath}`;
}

export async function getAppInfo(): Promise<AppInfo> {
  if (!isTauriRuntime()) {
    return {
      name: "haread",
      version: "0.1.0",
      platform: "browser-preview",
      vault_path: "~/haread/vault (preview)",
      protocol_origin: "http://haread.localhost",
      engine: "Rust + Tauri v2 + SQLite FTS5",
    };
  }
  return invoke<AppInfo>("get_app_info");
}

export async function listBooks(includeDeleted = false): Promise<Book[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Book[]>("list_books", { includeDeleted });
}

export async function listDeletedBooks(): Promise<Book[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Book[]>("list_deleted_books");
}

export async function searchBooks(query: string): Promise<Book[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Book[]>("search_books", { query });
}

export async function pickAndImportBooks(): Promise<Book[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Book[]>("pick_and_import_books");
}

export async function importBookPaths(paths: string[]): Promise<Book[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Book[]>("import_book_paths", { paths });
}

export async function openBook(bookId: string): Promise<OpenedBookSession> {
  return invoke<OpenedBookSession>("open_book", { bookId });
}

export async function closeBook(bookId: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("close_book", { bookId });
}

export async function getBookSection(
  bookId: string,
  sectionIndex: number,
): Promise<SectionPayload> {
  return invoke<SectionPayload>("get_book_section", { bookId, sectionIndex });
}

export async function searchInBook(
  bookId: string,
  query: string,
  maxResults = 80,
): Promise<BookSearchMatch[]> {
  if (!isTauriRuntime()) return [];
  return invoke<BookSearchMatch[]>("search_in_book", {
    bookId,
    query,
    maxResults,
  });
}

export async function saveBookCover(
  bookId: string,
  dataUrl: string,
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string>("save_book_cover", { bookId, dataUrl });
}

export async function toggleBookFavorite(
  bookId: string,
  isFavorite: boolean,
): Promise<Book> {
  return invoke<Book>("toggle_book_favorite", { bookId, isFavorite });
}

export async function toggleBookPinned(
  bookId: string,
  isPinned: boolean,
): Promise<Book> {
  return invoke<Book>("toggle_book_pinned", { bookId, isPinned });
}

export async function deleteBook(
  bookId: string,
  permanent = false,
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("delete_book", { bookId, permanent });
}

export async function restoreBook(bookId: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("restore_book", { bookId });
}

export async function listShelves(): Promise<Shelf[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Shelf[]>("list_shelves");
}

export async function createShelf(name: string): Promise<Shelf> {
  return invoke<Shelf>("create_shelf", { name });
}

export async function deleteShelf(shelfId: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("delete_shelf", { shelfId });
}

export async function assignBookToShelf(
  shelfId: string,
  bookId: string,
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("assign_book_to_shelf", { shelfId, bookId });
}

export async function removeBookFromShelf(
  shelfId: string,
  bookId: string,
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("remove_book_from_shelf", { shelfId, bookId });
}

export async function listShelfBooks(shelfId: string): Promise<Book[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Book[]>("list_shelf_books", { shelfId });
}

export async function listAllProgress(): Promise<ReadingProgress[]> {
  if (!isTauriRuntime()) return [];
  return invoke<ReadingProgress[]>("list_all_progress");
}

export async function saveReadingProgress(
  progress: ReadingProgress,
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("save_reading_progress", { progress });
}

export async function getSettings(): Promise<UserSettings> {
  if (!isTauriRuntime()) return DEFAULT_USER_SETTINGS;
  return invoke<UserSettings>("get_settings");
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("save_settings", { settings });
}

export async function listFreeAiPresets(): Promise<AiProviderPreset[]> {
  if (!isTauriRuntime()) {
    return [
      {
        id: "gemini",
        display_name: "Google Gemini (OpenAI Compat)",
        base_url: "https://generativelanguage.googleapis.com/v1beta/openai",
        default_model: "gemini-2.5-flash",
        free_tier_note: "Free tier via Google AI Studio",
      },
      {
        id: "groq",
        display_name: "Groq Cloud",
        base_url: "https://api.groq.com/openai/v1",
        default_model: "llama-3.3-70b-versatile",
        free_tier_note: "Free tier ultra-cepat",
      },
      {
        id: "ollama",
        display_name: "Ollama (Local Offline)",
        base_url: "http://127.0.0.1:11434/v1",
        default_model: "qwen2.5:7b",
        free_tier_note: "100% lokal & privat",
      },
    ];
  }
  return invoke<AiProviderPreset[]>("list_free_ai_presets");
}
