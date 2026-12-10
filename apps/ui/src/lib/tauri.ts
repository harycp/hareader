import { invoke } from "@tauri-apps/api/core";

export type AppTheme = "obsidian_dark" | "paper_light" | "warm_sepia";

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  vault_path: string;
  engine: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  description?: string | null;
  md5: string;
  format: string;
  publisher?: string | null;
  file_size: number;
  page_count: number;
  cover_hash?: string | null;
  cover_url?: string | null;
  cover_public_id?: string | null;
  layout: "reflowable" | "fixed";
  is_favorite: boolean;
  is_pinned: boolean;
  added_at: string;
  last_opened_at?: string | null;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Shelf {
  id: string;
  name: string;
  sort_order: number;
}

export interface AiProviderPreset {
  id: string;
  display_name: string;
  base_url: string;
  default_model: string;
  free_tier_note: string;
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function getAppInfo(): Promise<AppInfo> {
  if (!isTauriRuntime()) {
    return {
      name: "haread",
      version: "0.1.0",
      platform: "browser-preview",
      vault_path: "~/haread/vault (preview)",
      engine: "Rust + Tauri v2 + SQLite FTS5",
    };
  }
  return invoke<AppInfo>("get_app_info");
}

export async function listBooks(includeDeleted = false): Promise<Book[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Book[]>("list_books", { includeDeleted });
}

export async function searchBooks(query: string): Promise<Book[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Book[]>("search_books", { query });
}

export async function listShelves(): Promise<Shelf[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Shelf[]>("list_shelves");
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
