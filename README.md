<div align="center">

# haread

**A fast, local-first, cross-platform e-book reader built with Rust.**

[![Rust](https://img.shields.io/badge/Rust-Edition%202024-orange.svg)](#architecture)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB.svg)](#architecture)
[![SQLite FTS5](https://img.shields.io/badge/SQLite-WAL%20%2B%20FTS5-003B57.svg)](#architecture)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0--or--later-blue.svg)](#license)

[Features](#features) · [Supported Formats](#supported-formats) · [Architecture](#architecture) · [Free-Tier Infrastructure](#free-tier-cloud-infrastructure) · [Development](#local-development) · [Roadmap](#roadmap)

</div>

---

## Overview

**haread** is a modern, lightweight, privacy-focused e-book reader engineered around a native **Rust** core and **Tauri v2**. It is designed to deliver instant startup, minimal memory footprint, full-text SQLite FTS5 search, and a high-precision reading workspace — starting with **Desktop (Windows, macOS, Linux)** and sharing 100% of its Rust core crates for **Android** expansion.

All cloud features are strictly **optional** (offline-first by default) and engineered to run entirely on **100% free-tier infrastructure** with zero vendor lock-in. The companion Gateway API (`crates/haread-server`) enforces **Clean Architecture + Hexagonal Ports & Adapters** with automated boundary tests, structured `ApiResponse<T>` envelopes, `X-Correlation-ID` distributed tracing, and `secrecy::SecretString` credential protection.

---

## Features

### Library & Workspace

- **Instant Local Vault & SQLite FTS5**: Unified single-database storage (`haread.db` WAL + FTS5) with BM25 full-text search across titles, authors, descriptions, ISBNs, notes, and indexed book content.
- **Native OS Drag-and-Drop & Dialog Import**: Drop books or portable `.hdz` book archives directly onto the desktop window or use the native file picker with automatic MD5/partial-MD5 deduplication, cover extraction, and automatic PDF page-1 thumbnail generation.
- **High-Precision Workspace UI**: Collapsible dock sidebar, multi-tab workspace bar, grid/list bookshelf views, shelves, collections, favorites, finished/unread status badges, trash bin, and a keyboard-driven **Command Palette (`Ctrl+K`)**.
- **Built-in Workspace & Reading Paper Themes**: Three workspace themes (**Obsidian Dark**, **Paper Light**, **Warm Sepia**) using `--hr-*` tokens, plus **20 curated eye-care reading paper presets**, custom background/text hex pickers, brightness dimmer, **Per-Book Style Overrides** (sparse inheritance over global settings), custom local fonts (`.ttf`/`.otf`/`.woff`/`.woff2`), and Global/Per-Book Custom CSS.
- **Zero-Copy Streaming (`haread://`)**: Custom URI protocol streams chapters, images, scoped stylesheets, fixed-layout pages, raw PDFs, covers, and validated user-installed fonts directly from Rust without loading entire books into frontend memory.

### Reading Engine, Annotations & Study Tools

- **True Paginated & Reflowable Engine**: Pixel-exact horizontal multi-column pagination (`Single`, `Double` with odd-column tail spacer), continuous vertical scroll (`Scroll`), RTL (`direction: rtl`), vertical CJK (`writing-mode: vertical-rl`), smooth page-turn animation, cross-chapter stepping, scoped EPUB CSS + `@font-face` + inline SVG rendering, `#fragment` internal link navigation, and a **Floating Return Banner** after TOC/footnote/note jumps.
- **Canonical EPUB CFI 1.1 & Precision Search**: Native Rust CFI 1.1 parser/serializer/comparator (`crates/haread-formats/src/cfi.rs`), structural XPath + CFI reopen restoration, chapter byte-weighted progress, and Rust streaming in-book full-text search (`Ctrl+F`) highlighted via `CSS.highlights`.
- **Zero-DOM Anti-Drift Annotations & Footnotes**:
  - Highlights in 4 visual styles (`background`, `underline`, `strikethrough`, `wavy`) rendered via `CSS.highlights` with **Triple-Selector Anti-Drift Anchors** (`cfi_range`, UTF-16 `text_position`, and W3C `TextQuoteSelector` auto-healing) and out-of-flow note icon badges.
  - Dockable **Note Editor Drawer** supporting `Plain Text`, `Markdown`, and `HTML` with live XSS-safe Rust preview (`pulldown-cmark` + `ammonia`), multi-tag pills, and IME-safe `Ctrl+Enter`.
  - Structural **Bookmarks (`Ctrl+D`)** with active ribbon indicator and 4-tab in-reader left sidebar (`Daftar Isi` | `Cari` | `Bookmark` | `Catatan`).
  - Semantic + DOM-cloning **Inline Footnote Popover** (same-chapter & cross-chapter loading, backlink loop protection).
- **High-DPI PDF, Vector Ink & Manga/Comic Viewers**:
  - PDF vector canvas with aligned selectable `TextLayer` + Adaptive Gap-Bridging, zoom-invariant PDF text highlights (descending-width deduplication + clickable note badges), native PDF Outline TOC, and **Normalized Vector PDF Ink Canvas** (Pen, Highlighter, 5 Shapes, FreeText, Partial/Stroke Eraser, Command-Pattern Undo/Redo, Stylus auto-switch, enabled on **all** PDFs).
  - Comic viewer (`CBZ`/`CBT`/`CB7`) with `Single`/`Spread (Solo Cover)`/`Webtoon` and `RTL Manga` reading mode.
- **Canonical 5-Stage Reading Aids Pipeline**:
  - Chinese `S2T`/`T2S`/`S2TW`/`S2HK` conversion (text-node-only with `WeakMap` revert), Global & Per-Book **Text Rules** (`replace`, `delete`, `highlight` via CSS `::after`), Semantic **Text Color** (6 Unicode categories + Latin-dominant auto-disable + custom word groups), **Bionic Reading** (instant unwrap revert), and zero-DOM host overlays: **Reading Ruler** (stepped line-snapped & smooth pointer-follow), **RSVP Speed Reading** (ORP reticle, `Intl.Segmenter`, WPM 100–1200, sentence rewind/forward, sync-back), In-Place **Paragraph Focus Mode**, and delta-time **Auto-Scroll**.
- **Global Knowledge Hub, Quote Card Studio & Reading Statistics**:
  - Unified **Highlights, Notes & Bookmarks Hub** (`Semua | Catatan | Sorotan | Bookmark`) powered by SQLite FTS5 (`notes_fts`), multi-tag AND filtering, book/style filters, inline editing, and Jump-to-Book.
  - **Quote Card Studio**: 5 aesthetic templates, 4 aspect ratios (`1:1`, `4:5`, `16:9`, `Auto`), and high-DPI PNG (2x/3x) + pure vector SVG export.
  - **Reading Stats Dashboard**: 20s SQLite heartbeat tracking with 90s idle timeout, visibility/focus pause, midnight splitting, live EWMA ETA, 5 KPI cards (strict `books_finished >= 99.5%`, separate Current vs Longest Streak, Daily Goal ring), native SVG Bar/Area trend chart with Rust adaptive bucketing, 52-week activity heatmap, and Top 10 books leaderboard.
- **Multi-Format Export, `.hdz` Portability & WAL-Safe Auto-Snapshots**:
  - Native Rust export across **6 formats** (`Markdown`, RFC-4180 `CSV` with UTF-8 BOM, `JSON`, `Plain Text`, standalone `HTML`, and selectable-text vector `PDF`), automatic multi-book `.zip` bundling, and round-trip `.json`/`.csv` import with MD5 book matching.
  - Portable **`.hdz` Book Archives** bundling book binary, cover, notes, PDF ink layers, bookmarks, progress, reading sessions, and per-book style overrides with transactional pre-validated import.
  - **WAL-Safe Automated SQLite Snapshots (`VACUUM INTO` + ZIP)** on startup with automatic 30-snapshot rotation, one-click live online-backup restore (with pre-restore safety snapshot), and **Full Vault Backup/Restore** (including `books/`, `covers/`, `fonts/`, and `dicts/`).

### Ecosystem & Planned Integrations

- **BYO AI Assistant (Phase 5 — Rust SSE)**: OpenAI-compatible streaming client preconfigured for free-tier providers (**Google Gemini**, **Groq**, **OpenRouter**, and local **Ollama**) for translation, contextual Q&A, summaries, and dictionary lookup.
- **Local-First TTS & OCR (Phase 4–5)**: System/Web Speech TTS, BYO TTS APIs, and local offline OCR support for scanned PDFs.
- **Local Dictionaries & Standards (Phase 5)**: Local MDX/StarDict lookup, vocabulary history, **OPDS** catalog client, and **KOReader** progress sync (partial MD5).

---

## Supported Formats

`haread-formats` implements a unified `BookDocument` trait with magic-byte detection across 25+ document and archive formats, rolled out across three tiers:

| Tier                  | Formats                                                                                                                 | Engine Strategy                                                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Tier 1 (Live)**     | `EPUB` (2 & 3, scoped CSS & SVG), `PDF` (+ Vector Ink), `CBZ`, `CBT`, `CB7`, `TXT`, `MD`, `HTML`, `MHTML`, `FB2`, `HDZ` | Native Rust ZIP/TAR/7-Zip (`sevenz-rust`) streaming, `ammonia` HTML + scoped CSS sanitization, `lopdf` + vector canvas `TextLayer`, `chardetng`, transactional `.hdz` archives |
| **Tier 2 (Phase 4)**  | `CBR`, `MOBI`, `AZW`, `AZW3` (KF8), `DOCX`, `RTF`, `UMD`, `CHM`, `XPS`, `OXPS`, `DJVU`                                  | Native Rust binary & XML parsers                                                                                                                                               |
| **Tier 3 (Phase 4+)** | `DOC`, `OFD`, `PPTX`, `PPT`, PDF Reflow + Local OCR                                                                     | Extended parsers & pure-Rust/ONNX offline OCR                                                                                                                                  |

---

## Architecture

```mermaid
flowchart TB
    subgraph App["haread Client (Tauri v2 — Desktop now, Android ready)"]
        UI["apps/ui (React 19 + TypeScript + Tailwind v4 + Zustand)"]
        Host["apps/desktop (61 Tauri IPC Commands + haread:// Protocol)"]
        Core["Rust Core Crates: haread-models · haread-formats · haread-storage · haread-sync · haread-services"]
        SQLite[("Local SQLite WAL + FTS5 + LocalVault + Snapshots")]
    end

    subgraph Cloud["Optional 100% Free-Tier Cloud Stack"]
        Gateway["crates/haread-server (Clean Architecture Axum Gateway)"]
        PG[("PostgreSQL (database/migrations)")]
        Cache[("Hybrid Cache: Moka L1 + Upstash Redis L2")]
        Mail["Gmail SMTP (OTP & Send-to-Kindle)"]
        Cloudy["Cloudinary (SHA-256 Signed Cover Images)"]
        R2["Cloudflare R2 (10GB Free, 0 Egress Book Binaries)"]
    end

    UI <-->|"Tauri IPC + haread://"| Host
    Host --> Core
    Core --> SQLite
    Core <-->|"HTTPS JSON Envelope + JWT + X-Correlation-ID"| Gateway
    Core -.->|"Direct Signed Upload"| Cloudy
    Core -.->|"Direct Presigned Sync"| R2
    Gateway --> PG
    Gateway --> Cache
    Gateway --> Mail
    Gateway --> Cloudy
    Gateway --> R2
```

### Workspace Crates

| Path                     | Responsibility                                                                                                                                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `crates/haread-models`   | Shared domain entities (`Book`, `BookFormat`, `Note`, `TextAnchor`, `PdfInkPage`, `Bookmark`, `TextRule`, `BookStyleOverride`, `CustomFont`, `ReadingProgress`, `ReadingStatsSummary`, `SnapshotInfo`, `UserSettings`, `HareadError`).                  |
| `crates/haread-formats`  | Unified `BookDocument` trait, magic-byte detector, canonical EPUB CFI 1.1 engine, XSS-safe Markdown/HTML note renderer, scoped CSS/SVG sanitizer, streaming in-book search, and Tier 1–3 document parsers.                                              |
| `crates/haread-storage`  | Local SQLite WAL + FTS5 database (v2 migrations), `LocalVault` filesystem containment, notes/bookmarks/styles/rules/fonts/stats repositories, 6-format annotation exporter/importer, `.hdz` archive engine, and WAL-safe snapshots + full vault backup. |
| `crates/haread-sync`     | Offline-first record-level delta sync engine, conflict resolution (LWW), and `RemoteObjectStore` trait (Cloudflare R2 / WebDAV).                                                                                                                        |
| `crates/haread-services` | Client-side `HareadApiClient` (unwrapping `ApiEnvelope<T>`) and free-tier BYO AI OpenAI-compatible presets.                                                                                                                                             |
| `crates/haread-server`   | Clean Architecture Rust Axum API Gateway (`domain/`, `modules/<feature>/{ports,handler,usecase,repository}`, `pkg/`) with automated boundary tests (`tests/architecture_boundaries.rs`).                                                                |
| `apps/desktop`           | Tauri v2 host registering `haread://` streaming protocol (including `haread://font/<file_name>`), `BookSessionPool`, daily WAL-safe auto-snapshots, and **61 typed IPC commands**.                                                                      |
| `apps/ui`                | Thin React 19 + TypeScript + Tailwind CSS v4 frontend with Obsidian Dark, Paper Light, Warm Sepia, 20 paper presets, zero-DOM `CSS.highlights`, vector PDF Ink, Reading Aids, Knowledge Hub, Quote Card Studio, and Stats Dashboard.                    |
| `database/migrations`    | Standard PostgreSQL SQL migrations (`001` & `002`) for manual auth, sessions, library metadata, annotations, styles, text rules, and reading stats.                                                                                                     |

---

## Free-Tier Cloud Infrastructure

All secrets remain strictly server-side inside `haread-server` (Gateway Mode) wrapped in `secrecy::SecretString`:

| Service                        | Purpose                                                                                    | Free-Tier Strategy                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| **PostgreSQL** (`database/`)   | Manual auth (`users`, `auth_sessions`, `auth_otps`) & delta-synced metadata/notes/progress | Text & metadata only — easily fits within 500 MB free PostgreSQL tiers                      |
| **Cloudinary**                 | Book cover images & user avatars                                                           | Server-issued SHA-256 signed direct uploads with automatic `f_auto,q_auto` optimization     |
| **Cloudflare R2**              | Optional cloud sync for large book binaries (`EPUB`/`PDF`/`CBZ`)                           | **10 GB storage + 0 egress fees** via presigned URLs (WebDAV & Local Folder also supported) |
| **Gmail SMTP**                 | Auth OTP verification emails & Send-to-Kindle delivery                                     | App Password via Rust `lettre`, protected by per-user hourly/daily rate limits              |
| **Moka L1 + Upstash Redis L2** | Ephemeral OTP TTL, rate-limiting, & metadata caching                                       | In-memory L1 absorbs hot reads + 500,000 commands/month free Upstash REST L2                |
| **BYO AI**                     | Translation, Q&A, summaries, AI dictionary                                                 | Direct client connection to Gemini Free, Groq, OpenRouter `:free`, or local Ollama          |
| **GitHub Releases**            | Cross-platform desktop installers & auto-updates                                           | Free global distribution CDN                                                                |

See [`docs/INFRASTRUCTURE_SETUP.md`](./docs/INFRASTRUCTURE_SETUP.md) for step-by-step setup instructions.

---

## Local Development

### Prerequisites

- **Rust** (stable toolchain, edition 2024 — `rustc`, `cargo`, `rustfmt`, `clippy`)
- **Node.js** `>= 20` and **pnpm** `>= 10`
- OS WebView dependencies for Tauri v2 (WebView2 on Windows, WebKitGTK on Linux, Xcode CLT on macOS)

### Setup & Run

1. **Copy environment template**:

   ```bash
   cp .env.example .env
   ```

2. **Install UI dependencies & build frontend**:

   ```bash
   pnpm --dir apps/ui install
   pnpm --dir apps/ui build
   ```

3. **Verify Rust workspace, Clean Architecture boundaries, formatting, and lints**:

   ```bash
   cargo fmt --all -- --check
   cargo clippy --workspace --exclude haread-desktop --all-targets -- -D warnings
   cargo check --workspace
   cargo test --workspace --exclude haread-desktop
   ```

4. **Launch desktop app in development mode**:

   ```bash
   pnpm --dir apps/ui tauri dev
   ```

5. _(Optional)_ **Run the Rust API Gateway locally**:
   ```bash
   cargo run -p haread-server --bin api
   ```

---

## Roadmap

- [x] **Phase 0 — Workspace & Infrastructure Foundation**: 7-crate Rust workspace (`rustfmt.toml`, `clippy.toml`, `deny.toml`), Tauri v2 host + `haread://` protocol, SQLite WAL + FTS5, PostgreSQL manual-auth schema (`database/`), Clean Architecture `haread-server` (Argon2id+JWT, Gmail SMTP, Hybrid Moka+Upstash cache, Cloudinary SHA-256 signing, `ApiResponse<T>`, `X-Correlation-ID`, automated `architecture_boundaries` tests), and high-precision UI shell with Command Palette (`Ctrl+K`).
- [x] **Phase 1 — Core Local Reader MVP**: Book import to `LocalVault` with MD5/partial-MD5 deduplication & cover extraction, native Rust Tier 1 parsers (`EPUB`, `PDF`, `CBZ/CBT`, `TXT`, `MD`, `HTML/MHTML`, `FB2`), zero-copy `haread://` protocol streaming (`BookSessionPool`), Bookshelf/Shelves/Trash management, and multi-tab Reader workspace.
- [x] **Phase 1.5 — Core Engine Hardening**: True horizontal multi-column pagination (`Single`/`Double` with odd-column tail spacer & RTL), cross-chapter page stepping, structural XPath/CFI reopen restoration, byte-weighted reading progress, scoped EPUB CSS + `@font-face` + inline SVG rewriting, `#fragment` TOC & internal link navigation, Rust streaming in-book full-text search (`Ctrl+F`) with anti-drift `CSS.highlights`, PDF `TextLayer` + native Outline TOC + `Single`/`Spread (Solo Cover)`/`Continuous Scroll` + automatic page-1 cover thumbnail generation, Comic `CB7` (`sevenz-rust`) + `Solo Cover` + `RTL Manga`, and native OS Drag-and-Drop import.
- [x] **Phase 2 — Annotations, PDF Ink, Reading Aids, Stats & Portability**: Canonical Rust CFI 1.1 & XSS-safe Markdown preview, zero-DOM `CSS.highlights` with Triple-Selector auto-healing anchors, Selection Popover & Note Editor Drawer, structural Bookmarks & semantic DOM-cloning Footnote Popover, Normalized Vector PDF Ink (all PDFs, Stylus auto-switch, Undo/Redo, Partial/Stroke Eraser) + zoom-invariant PDF highlights + Adaptive TextLayer gap-bridging, 5-Stage Reading Aids Pipeline (S2T/T2S, Text Rules, Text Color, Bionic, Reading Ruler, RSVP, Paragraph Focus, Auto-Scroll), 20 Paper Presets + Per-Book Style Overrides + Custom Local Fonts (`haread://font/`) + Custom CSS, Global Notes/Bookmarks Hub (`notes_fts`), Quote Card Studio (PNG/SVG), Reading Stats Dashboard (20s heartbeat, idle/focus pause, midnight split, Current vs Longest Streak, adaptive chart, 52-week heatmap, EWMA ETA), 6-format Export + Round-Trip Import, portable `.hdz` archives, and WAL-safe `VACUUM INTO` auto-snapshots + Full Vault Backup/Restore.
- [ ] **Phase 3 — Manual Auth, Delta Sync & Free Cloud**: Full `haread-server` auth/OTP PostgreSQL persistence, offline-first delta sync, Cloudinary cover sync, Cloudflare R2 / WebDAV binary sync, and Send-to-Kindle delivery.
- [ ] **Phase 4 — Tier 2 & Tier 3 Format Expansion**: `CBR`, `MOBI/AZW3`, `DOCX`, `RTF`, `UMD`, `CHM`, `XPS`, `DJVU`, `DOC`, `OFD`, `PPTX`, and PDF Reflow + Local OCR.
- [ ] **Phase 5 — Advanced Ecosystem**: BYO AI SSE assistant, TTS with sentence highlighting, local MDX/StarDict dictionaries, OPDS client, KOReader sync, plugin sandbox, App Lock, and GitHub Releases updater.
- [ ] **Phase 6 — Android Expansion (Tauri v2 Mobile)**: Shared Rust core on Android, touch gestures & selection auto-turn, Android SAF import, and APK/AAB packaging.

---

## Contributing

Please read [`AGENTS.md`](./AGENTS.md) before making changes to understand crate boundaries, Clean Architecture enforcement rules, IPC registration rules, theme tokens, and security invariants.

---

## License

Licensed under the **GNU Affero General Public License v3.0 or later (`AGPL-3.0-or-later`)**.
