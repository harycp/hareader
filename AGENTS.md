# AGENTS.md — Engineering & Architecture Guide for `haread`

This document defines the authoritative architecture, Clean Architecture boundaries, invariants, security rules, build commands, and coding conventions for **haread**. Read the relevant sections before modifying any crate, backend vertical slice, UI module, database migration, or IPC boundary.

---

## 1. Hard Rules (Non-Negotiable)

1. **Never Auto-Commit or Push**: Never run `git commit`, `git push`, or destructive git commands unless explicitly instructed by the user. Present changes and verification results so the user controls git history.
2. **Strict Brand Hygiene**: This repository is exclusively **haread**. Do not introduce third-party reader/editor brand names in identifiers, CSS variables, theme enums, comments, filenames, or UI copy. All theme tokens use the `--hr-*` prefix and `.font-mono-hr` utility class.
3. **Zero Secrets in Client Binaries**: Never embed database credentials (`DATABASE_URL`), JWT signing keys, `GMAIL_SMTP_APP_PASSWORD`, `UPSTASH_REDIS_REST_TOKEN`, `CLOUDINARY_API_SECRET`, or `R2_SECRET_ACCESS_KEY` inside `apps/desktop` or `apps/ui`. All privileged cloud operations execute exclusively in `crates/haread-server` (Gateway Mode) and wrap secrets in `secrecy::SecretString`.
4. **Strict Clean Architecture Boundaries (`crates/haread-server`)**: Layer rules are enforced automatically by `crates/haread-server/tests/architecture_boundaries.rs`. Never bypass them (see Section 4).
5. **No Direct DB/FS Access from WebView**: `apps/ui` must never touch SQLite or the local filesystem directly. All persistence, indexing, exports, snapshots, and file streaming go through typed Tauri IPC commands (`apps/desktop/src/lib.rs`) and the `haread://` custom protocol.
6. **Vault Path Containment**: Any filesystem operation on user books, covers, fonts, or snapshots must pass through `haread_storage::LocalVault::validate_child_path` to prevent path traversal outside the vault root.
7. **Search Before Creating**: Check existing crates, vertical slices, models, and hooks before adding new modules or utility files.

---

## 2. Commands & Verification Matrix

Run all Rust commands from the workspace root (`haread/`) and UI commands from `haread/apps/ui/` (or via root `package.json` scripts).

```bash
# --- Rust Workspace ---
cargo fmt --all -- --check                                         # Enforce rustfmt.toml (max_width=100, reorder_imports)
cargo clippy --workspace --exclude haread-desktop --all-targets -- -D warnings  # Zero-warning strict lints (clippy.toml)
cargo check --workspace                                            # Type-check all 7 crates (including Tauri desktop host)
cargo test --workspace --exclude haread-desktop                    # Unit tests + Clean Architecture boundary & HTTP contract tests
cargo run -p haread-server --bin api                               # Run the local Rust API Gateway (default 127.0.0.1:8787)

# --- Frontend UI (apps/ui) ---
pnpm --dir apps/ui install                                         # Install frontend dependencies (pnpm-workspace.yaml allowBuilds)
pnpm --dir apps/ui typecheck                                       # TypeScript strict check (tsc --noEmit)
pnpm --dir apps/ui build                                           # Production bundle (tsc + vite build -> apps/ui/dist)
pnpm --dir apps/ui dev                                             # Vite dev server on http://127.0.0.1:1420

# --- Desktop App (Tauri v2) ---
pnpm --dir apps/ui tauri dev                                       # Launch desktop app with HMR
pnpm --dir apps/ui tauri build                                     # Build release desktop installers
```

### Workspace Quality Configs

- **`rustfmt.toml`**: `edition = "2024"`, `max_width = 100`, `reorder_imports = true`, `use_field_init_shorthand = true`.
- **`clippy.toml`**: `cognitive-complexity-threshold = 25`, `too-many-arguments-threshold = 7`.
- **`deny.toml`**: Supply-chain license, advisory, and duplicate crate policy (`cargo deny check`).
- **`.cargo/config.toml`**: Sets `target-dir = "C:/Users/Public/haread-target"` so MinGW `windres` never fails on spaces in user profile paths and multi-GB build artifacts stay outside cloud-synced folders.
- **`apps/desktop/Cargo.toml`**: Uses `crate-type = ["rlib"]` during desktop development to avoid slow Windows GNU `staticlib`/`cdylib` link times. Re-enable `["staticlib", "cdylib", "rlib"]` when building mobile targets (Phase 6 Android).

---

## 3. Workspace Architecture

`haread` follows a **Rust-First Dual-Layer Architecture**: ~85% of application logic (parsing, archive streaming, CFI 1.1 parsing/ordering, Markdown/HTML sanitization, PDF metadata, SQLite FTS5 indexing, in-book search, reading statistics aggregation, multi-format export/import, `.hdz` packaging, WAL-safe snapshots, delta sync, authentication, and networking) resides in platform-agnostic Rust crates shared between Desktop (current focus) and Android (Phase 6 via Tauri v2 Mobile).

```text
haread/
├── Cargo.toml                              # Rust Cargo Workspace root (edition 2024, uuid v4+v7, release profile)
├── rustfmt.toml                            # Code formatting rules
├── clippy.toml                             # Cognitive complexity & function signature lint thresholds
├── deny.toml                               # Dependency security & license audit config
├── .cargo/config.toml                      # Space-free target-dir outside synced directories
├── .env.example                            # Complete server & client env contract
├── database/
│   └── migrations/
│       ├── 001_initial_schema.sql          # Standard PostgreSQL schema (Manual Auth + Sync + Cloudinary + R2)
│       └── 002_phase2_annotations_and_styles.sql  # Phase 2 PostgreSQL parity (bookmarks, styles, sessions, text_rules)
├── crates/
│   ├── haread-models/                      # Pure domain structs (Book, Note, TextAnchor, PdfInkPage, TextRule, Stats, Config)
│   ├── haread-formats/                     # BookDocument trait, detector, CFI 1.1, Markdown sanitizer, CSS/SVG sanitizer, search, parsers
│   ├── haread-storage/                     # SQLite WAL + FTS5 (v2), LocalVault, notes/bookmarks/styles/stats repos, exporter, .hdz, snapshots
│   ├── haread-sync/                        # Offline-first DeltaSyncEngine, conflict resolution, RemoteObjectStore (R2/WebDAV)
│   ├── haread-services/                    # Client-side HareadApiClient (ApiEnvelope) & BYO AI OpenAI-compatible presets
│   └── haread-server/                      # Clean Architecture Axum Gateway API (bin: api)
├── apps/
│   ├── desktop/                            # Tauri v2 host (61 IPC commands, BookSessionPool, haread:// protocol, startup auto-snapshot)
│   └── ui/                                 # Thin React 19 + TypeScript + Tailwind CSS v4 + Zustand workspace UI
└── docs/
    └── INFRASTRUCTURE_SETUP.md             # Free-tier deployment & credentials setup guide
```

### Crate Dependency Boundaries

- `haread-models`: Leaf crate. Depends only on `serde`, `serde_json`, `thiserror`, `chrono`, `uuid`. Never add I/O, HTTP, or SQLite dependencies here.
- `haread-formats`: Depends on `haread-models` + pure format/archive parsers (`zip`, `tar`, `sevenz-rust`, `lopdf`, `quick-xml`, `ammonia`, `pulldown-cmark`, `chardetng`). Remains UI-agnostic and compiles cleanly on Desktop and Android.
- `haread-storage`: Depends on `haread-models` + `rusqlite` (`bundled`, `backup`) + `zip`. Owns all SQLite schema migrations, FTS5 sync updates, `LocalVault` filesystem safety, 6-format annotation export/import, `.hdz` packaging, and WAL-safe `VACUUM INTO` snapshots.
- `haread-sync`: Depends on `haread-models` (+ `haread-storage` & `reqwest` when sync orchestration is wired). Never embeds vendor-specific auth SDKs.
- `haread-services`: Client-side HTTP adapters pointing at `haread-server` (unwrapping `ApiEnvelope<T>`) and user-configured BYO AI endpoints.
- `haread-server`: Standalone Clean Architecture server binary (`api`) and library crate. Never imported by `apps/desktop`.

---

## 4. Backend Clean Architecture (`crates/haread-server`)

`crates/haread-server` implements **Clean Architecture + Hexagonal Ports & Adapters** with vertical feature slices:

```text
crates/haread-server/
├── src/
│   ├── bin/api.rs                  # Binary entrypoint: dotenvy, JSON tracing, graceful Ctrl+C/SIGTERM shutdown
│   ├── lib.rs                      # AppState + build_router() with CORS, Trace, CatchPanic, CorrelationId
│   ├── config/mod.rs               # Typed AppConfig with secrecy::SecretString
│   ├── domain/                     # Pure entities & camelCase DTOs (auth, mail, media, system)
│   ├── modules/                    # Vertical feature slices (auth, mail, media, system)
│   │   └── <feature>/
│   │       ├── mod.rs
│   │       ├── ports.rs            # Persistence/service port traits
│   │       ├── handler/            # Thin Axum HTTP routers & extractors (calls usecase/ only)
│   │       ├── usecase/            # Pure business orchestration (unit-testable with mock ports)
│   │       └── repository/         # PostgreSQL adapters implementing ports.rs
│   └── pkg/                        # Shared infrastructure primitives
│       ├── cache/                  # CachePort + HybridCache (Moka L1 + Upstash Redis REST L2)
│       ├── constants/              # Timeouts, rate-limit caps, headers, defaults
│       ├── error/                  # AppError, AppResult, ResponseCode, SuccessReason, ErrorReason, FieldViolation
│       ├── mailer/                 # MailerPort + AppMailer (Gmail SMTP lettre / Console dev adapter)
│       ├── middleware/             # correlation_id (tokio::task_local! UUIDv7) + auth_guard (Bearer JWT)
│       ├── response/               # Unified ApiResponse<T> envelope + IntoResponse for ApiResponse & AppError
│       ├── security/               # Argon2id password hashing, HS256 JWT, 6-digit OTP + SHA-256
│       └── storage/                # CoverStoragePort + CloudinaryClient (SHA-256 signing & constant-time verify)
└── tests/
    └── architecture_boundaries.rs  # Automated static layer-violation scanner + HTTP envelope contract tests
```

### Enforced Layer Boundary Rules

1. `domain/` must **NEVER** import `axum`, `tower`, `hyper`, `http::`, `sqlx`, `redis`, `reqwest`, or `crate::modules`.
2. `pkg/error/` must **NEVER** import `axum`, `sqlx`, or `redis` (`IntoResponse` lives exclusively in `pkg/response/`).
3. `modules/*/usecase/` must **NEVER** import `axum`, `tower`, `hyper`, `http::`, `sqlx`, `redis`, or `::handler`.
4. `modules/*/handler/` must **NEVER** import `sqlx`, `redis`, or `::repository` (must call `usecase/`).
5. `modules/*/repository/` must **NEVER** import `axum`, `tower`, `hyper`, `::handler`, or `::usecase`.

### Unified HTTP Envelope & Tracing Contract

Every JSON response from `haread-server` uses camelCase `ApiResponse<T>` and echoes `X-Correlation-ID` (sanitized inbound or newly generated `Uuid::now_v7()`):

```json
{
  "success": true,
  "code": 200,
  "status": "OK",
  "message": "Layanan haread aktif",
  "correlationId": "0195...",
  "data": { "...": "..." },
  "meta": null,
  "errors": null
}
```

### Rust Coding Standards

- Begin every module with a concise `//!` doc comment explaining its boundary and purpose.
- Annotate pure constructors and getters with `#[must_use]`.
- Wrap all secrets (`DATABASE_URL`, JWT secrets, SMTP password, Upstash token, Cloudinary API secret) in `secrecy::SecretString`.
- Use `Uuid::now_v7()` for time-ordered primary IDs and correlation IDs.
- Never serialize `AppError::internal_source` to HTTP clients; log it server-side with `correlation_id`.

---

## 5. Book Format, Rendering & Annotation Pipeline

### 5.1 Unified `BookDocument` Contract (`crates/haread-formats/src/lib.rs`)

Every supported format implements `BookDocument: Send + Sync`:

- **Format Detection** (`detector.rs`): Always inspect file magic bytes first (`%PDF-`, `AT&TFORM`, `ITSF`, `0xDE9A9B89`, `{\rtf`, `Rar!`, `7z`, `BOOKMOBI`/`TEXtREAd`), then fall back to extension for ZIP-container formats (`epub`, `cbz`, `docx`, `xps`, `ofd`, `pptx`, `hdz`) and text formats (`txt`, `md`, `html`, `fb2`).
- **Two Rendering Paths**:
  1. **Reflowable (`LayoutMode::Reflowable`)**: Rust extracts, normalizes, and sanitizes section XHTML/HTML (`ammonia` preserving inline SVG elements/geometry & `<a href>` chapter links), rewrites relative `src`/`xlink:href`/`<image href>` paths to `<protocol_origin>/book/<book_id>/asset/<path>`, and extracts + scopes linked/inline CSS under `.hr-book-scope` (rewriting CSS `url(...)` fonts/images while keeping `@font-face`). The WebView lays out content via true horizontal CSS multi-column pagination (`single`, `double` with odd-column tail spacer & RTL support), vertical scroll (`scroll`), or `writing-mode: vertical-rl`, tracking precision structural XPath/CFI & chapter byte-weighted progress (`apps/ui/src/lib/readerEngine.ts`).
  2. **Fixed-Layout (`LayoutMode::Fixed`)**: Comic archives (`cbz`/`cbt`/`cb7` via `sevenz-rust`) stream individual image pages via `/book/<book_id>/page/<index>` (`Single`, `Spread` with Solo Cover & `RTL Manga`, `Webtoon`); PDF streams raw binary via `/book/<book_id>/raw` for high-DPI vector canvas + aligned `TextLayer` (with Adaptive Gap-Bridging) + zoom-invariant PDF highlights (z:1 visual, z:4 note badges) + normalized Vector Ink Canvas (z:10, active on all PDFs, DPR-sharp, Stylus auto-switch, Command-Pattern Undo/Redo).

### 5.2 Custom Protocol `haread://` (`apps/desktop/src/protocol.rs` & `session.rs`)

- Replaces full-file `ArrayBuffer` loads and browser `Blob URL` churn with zero-copy streaming directly from open `BookSessionPool` handles in Rust (`http://haread.localhost/...` on Windows WebView2, `haread://localhost/...` on macOS/Linux).
- Active route namespace:
  - `/book/<book_id>/section/<index>` — Normalized, sanitized HTML payload for reflowable chapter
  - `/book/<book_id>/asset/<relative_path>` — Streaming images, fonts, stylesheets
  - `/book/<book_id>/page/<index>?scale=<f32>` — Fixed-layout rendered page image
  - `/book/<book_id>/raw` — Zero-copy raw PDF stream
  - `/cover/<book_id>` — Local cached cover thumbnail
  - `/font/<file_name>` — Validated user-installed local font stream (`.ttf`, `.otf`, `.woff`, `.woff2`)

### 5.3 Highlighting, Reading Aids & Anti-Drift Invariant

When modifying reader highlights, search hits, notes, text replacement rules, semantic text coloring, or Bionic Reading in `apps/ui`:

- **Never insert synthetic characters into document `TextNode`s and never call `splitText()` or wrap user highlights in `<span>`.**
- All user highlights (`background`, `underline`, `strikethrough`, `wavy`) and search hits render via the **CSS Custom Highlight API** (`CSS.highlights` + `::highlight(hr-hl-*)` / `::highlight(hr-search-hit)`), anchored to `#haread-prose-root` with Triple-Selector `TextAnchor` (`cfi_range`, UTF-16 `text_position`, and W3C `TextQuoteSelector` auto-healing).
- **Mandatory Pipeline Execution Order (`apps/ui/src/lib/readingAids.ts`)**:
  1. Revert previous visual wrappers (`revertReadingAidsPipeline` + `root.normalize()`)
  2. Stage 1: Chinese `S2T`/`T2S` (text-node-only with `WeakMap` original-text restore)
  3. Stage 2: Global & Per-Book `TextRules` (original text preserved inside `font-size: 0` spans; replacement shown via CSS `::after`)
  4. Stage 3: Semantic `TextColor` (Unicode `codePointAt`, Latin-dominant >= 90% auto-disable)
  5. Stage 4: `BionicReading` (non-CJK alphabetic words only; instant unwrap revert)
  6. Stage 5: `applyChapterHighlights()` via `CSS.highlights` — **ALWAYS runs LAST** on the stabilized `TextNode`s so `replaceChild` from earlier visual stages never collapses live `Range` objects, while UTF-16 character offsets stay 100% invariant.
- Decorative note badges, Reading Ruler, RSVP Speed Reading, and Return Banner mount strictly in **out-of-flow sibling host overlays** outside `#haread-prose-root`.

---

## 6. Adding IPC Commands (`apps/desktop` ↔ `apps/ui`)

Every new IPC command requires synchronized updates in **all three places**:

1. **Rust handler** in `apps/desktop/src/lib.rs` (annotated with `#[tauri::command]`) AND registered inside `tauri::generate_handler![...]` (currently **61 commands** covering library, shelves, reading sessions, search, notes/highlights, bookmarks, PDF ink, per-book style overrides, text rules, custom fonts, reading stats heartbeats, 6-format export/import, Quote Card binary save, `.hdz` packages, WAL-safe snapshots, and full vault backup/restore).
   - Validate all user-supplied IDs, queries, and paths before invoking storage/format engines.
   - Return `Result<T, String>` (mapping `HareadError` to clean user-facing error messages; never panic on untrusted book files).
2. **Capabilities** in `apps/desktop/capabilities/default.json` if the command requires additional Tauri plugin permissions.
3. **Typed TypeScript wrapper** in `apps/ui/src/lib/tauri.ts` with a safe browser-preview fallback (`isTauriRuntime()`).

---

## 7. Frontend UI & State Conventions (`apps/ui`)

- **Design Tokens (`apps/ui/src/styles/haread-theme.css`)**:
  - Three built-in workspace themes controlled via `<html data-theme="...">`: `obsidian_dark` (default), `paper_light`, `warm_sepia`, plus 20 curated reading paper presets in `readingAids.ts`.
  - Always reference `var(--hr-bg)`, `var(--hr-surface)`, `var(--hr-elevated)`, `var(--hr-border)`, `var(--hr-text)`, `var(--hr-text-muted)`, `var(--hr-accent)`, etc. Never hardcode hex colors inside components except for user-customizable highlight/ink/quote-card palettes.
- **Zustand Store (`apps/ui/src/store/useHareadStore.ts`)**:
  - Use granular field selectors in components (e.g., `const books = useHareadStore((s) => s.books);`) to avoid unnecessary re-renders during reading/scrolling.
  - Keep non-UI business logic (parsing, hashing, encryption, SQL queries, stats aggregation, export serialization, `.hdz` packaging, full-book search) in Rust, not in Zustand actions.
- **TypeScript Strictness**:
  - `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`. Avoid `any`; define explicit interfaces mirroring Rust Serde models in `haread-models`.
- **Event Throttling & Persistence Safety**:
  - High-frequency reader DOM events (`scroll`, `wheel`, `mousemove`, `resize`, `selectionchange`) must be throttled/debounced and guarded with refs so progress saves and viewport measurements do not trigger redundant React renders or SQLite writes.
  - Debounced writers (progress, PDF ink, reading heartbeats) must flush pending dirty state cleanly on unmount or page/tab switch.

---

## 8. Database, Manual Auth & Free-Tier Cloud Boundaries

| Layer                     | Implementation                                                                                                 | Location                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Local DB**              | Single SQLite file (`haread.db`, WAL mode, schema v2) + FTS5 (`books_fts`, `notes_fts`)                        | `crates/haread-storage/src/migrations.rs`                                             |
| **Cloud DB**              | Standard PostgreSQL schema (`users`, `auth_sessions`, `auth_otps`, library, annotations, styles, rules, stats) | `database/migrations/001_initial_schema.sql`, `002_phase2_annotations_and_styles.sql` |
| **Authentication**        | Manual Argon2id password hashing + HS256 JWT + 6-digit email OTP                                               | `crates/haread-server/src/pkg/security/` & `src/modules/auth/`                        |
| **Email**                 | Gmail SMTP via `lettre` (`MailerPort` + `ConsoleMailer` dev adapter)                                           | `crates/haread-server/src/pkg/mailer/` & `src/modules/mail/`                          |
| **Cache & Rate Limit**    | Two-tier `HybridCache` (`moka` L1 + Upstash Redis REST L2)                                                     | `crates/haread-server/src/pkg/cache/`                                                 |
| **Cover / Media Storage** | Cloudinary (SHA-256 deterministic signed uploads & constant-time verify)                                       | `crates/haread-server/src/pkg/storage/cloudinary.rs` & `src/modules/media/`           |
| **Book Binary Storage**   | Local Vault (default) + Cloudflare R2 (presigned S3-compatible, 10GB free, 0 egress) / WebDAV                  | `crates/haread-sync/src/lib.rs`                                                       |

### Sync Schema Invariant

Every synced entity table (SQLite and PostgreSQL) must carry:

- `id` (UUID string)
- `updated_at` (RFC 3339 / `TIMESTAMPTZ` UTC)
- `deleted_at` (nullable tombstone for soft-delete delta propagation)

When altering any synced column in `crates/haread-storage/src/migrations.rs`, update `database/migrations/` and `crates/haread-models` in the same change.

---

## 9. Logging, Privacy & Security Hygiene

- Never log passwords, JWTs, refresh tokens, SMTP app passwords, API keys, or full user filesystem paths at `info` level.
- Sanitize all HTML & CSS extracted from untrusted EPUB/HTML/MHTML/CHM/FB2 books and Markdown/HTML notes before rendering inside reader views (`ammonia` + `.hr-book-scope` CSS scoping, strip `<script>`/`@import`/`expression(`).
- Validate every ZIP archive entry (`.hdz`, full vault backups, snapshots) against path traversal (`..`, leading `/`/`\`) and magic headers (`SQLite format 3\0`) before mutating local state.
- Verify SHA-256 checksums (`script_sha256`) before executing any user-installed plugin inside an isolated sandbox.
