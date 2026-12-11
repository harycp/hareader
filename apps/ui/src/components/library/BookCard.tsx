import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  FolderPlus,
  Package,
  Pin,
  RotateCcw,
  Star,
  Trash2,
} from "lucide-react";
import {
  type Book,
  type ReadingProgress,
  type Shelf,
  buildHareadUrl,
} from "../../lib/tauri";

interface BookCardProps {
  book: Book;
  viewMode: "grid" | "list";
  protocolOrigin: string;
  progress?: ReadingProgress;
  shelves: Shelf[];
  isTrash?: boolean;
  onOpen: (bookId: string) => void;
  onToggleFavorite: (book: Book) => void;
  onTogglePinned: (book: Book) => void;
  onToggleFinished?: (bookId: string, currentlyFinished: boolean) => void;
  onExportHdz?: (bookId: string) => void;
  onMoveToTrash: (bookId: string) => void;
  onRestore?: (bookId: string) => void;
  onDeletePermanent?: (bookId: string) => void;
  onAssignShelf: (shelfId: string, bookId: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function BookCard({
  book,
  viewMode,
  protocolOrigin,
  progress,
  shelves,
  isTrash = false,
  onOpen,
  onToggleFavorite,
  onTogglePinned,
  onToggleFinished,
  onExportHdz,
  onMoveToTrash,
  onRestore,
  onDeletePermanent,
  onAssignShelf,
}: BookCardProps) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [shelfMenuOpen, setShelfMenuOpen] = useState(false);

  const coverUrl = book.cover_hash
    ? buildHareadUrl(protocolOrigin, `cover/${book.id}`)
    : (book.cover_url ?? null);
  const pct = Math.min(100, Math.max(0, Math.round(progress?.percentage ?? 0)));
  const isFinished = (progress?.percentage ?? 0) >= 99.5;

  if (viewMode === "list") {
    return (
      <div
        className="group flex items-center justify-between gap-3 rounded-md border px-3 py-2 transition-colors"
        style={{
          backgroundColor: "var(--hr-surface)",
          borderColor: "var(--hr-border)",
        }}
      >
        <button
          type="button"
          disabled={isTrash}
          onClick={() => onOpen(book.id)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
        >
          <div
            className="flex h-11 w-8 shrink-0 items-center justify-center overflow-hidden rounded border text-[9px] font-semibold uppercase"
            style={{
              backgroundColor: "var(--hr-bg)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-accent)",
            }}
          >
            {coverUrl && !coverFailed ? (
              <img
                src={coverUrl}
                alt={book.title}
                onError={() => setCoverFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              book.format
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {book.is_pinned && (
                <Pin
                  className="h-3 w-3 shrink-0"
                  style={{ color: "var(--hr-amber)" }}
                />
              )}
              <span className="truncate text-xs font-semibold">
                {book.title}
              </span>
            </div>
            <div
              className="mt-0.5 truncate text-[11px]"
              style={{ color: "var(--hr-text-muted)" }}
            >
              {book.author || "Unknown Author"} •{" "}
              <span className="font-mono-hr uppercase">{book.format}</span> •{" "}
              {formatFileSize(book.file_size)}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {!isTrash && (
            <div className="hidden w-24 items-center gap-1.5 sm:flex">
              <div
                className="h-1.5 flex-1 overflow-hidden rounded-full"
                style={{ backgroundColor: "var(--hr-bg)" }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: isFinished
                      ? "var(--hr-green)"
                      : "var(--hr-accent)",
                  }}
                />
              </div>
              <span
                className="font-mono-hr w-8 text-right text-[10px]"
                style={{ color: "var(--hr-text-muted)" }}
              >
                {pct}%
              </span>
            </div>
          )}

          {isTrash ? (
            <>
              <button
                type="button"
                onClick={() => onRestore?.(book.id)}
                className="flex items-center gap-1 rounded border px-2 py-1 text-[11px]"
                style={{
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-green)",
                }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>Pulihkan</span>
              </button>
              <button
                type="button"
                onClick={() => onDeletePermanent?.(book.id)}
                className="flex items-center gap-1 rounded border px-2 py-1 text-[11px]"
                style={{
                  borderColor: "var(--hr-border)",
                  color: "var(--hr-red)",
                }}
              >
                <Trash2 className="h-3 w-3" />
                <span>Hapus</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-1">
              {onToggleFinished && (
                <button
                  type="button"
                  onClick={() => onToggleFinished(book.id, isFinished)}
                  title={
                    isFinished
                      ? "Tandai Belum Dibaca"
                      : "Tandai Selesai Dibaca (100%)"
                  }
                  className="rounded p-1"
                  style={{
                    color: isFinished
                      ? "var(--hr-green)"
                      : "var(--hr-text-faint)",
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </button>
              )}
              {onExportHdz && (
                <button
                  type="button"
                  onClick={() => onExportHdz(book.id)}
                  title="Ekspor Paket Portabel .hdz"
                  className="rounded p-1"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  <Package className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleFavorite(book)}
                title="Favorit"
                className="rounded p-1"
                style={{
                  color: book.is_favorite
                    ? "var(--hr-amber)"
                    : "var(--hr-text-faint)",
                }}
              >
                <Star className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onTogglePinned(book)}
                title="Sematkan"
                className="rounded p-1"
                style={{
                  color: book.is_pinned
                    ? "var(--hr-accent)"
                    : "var(--hr-text-faint)",
                }}
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMoveToTrash(book.id)}
                title="Pindahkan ke Trash"
                className="rounded p-1"
                style={{ color: "var(--hr-text-faint)" }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="group relative flex flex-col overflow-hidden rounded-md border transition-colors"
      style={{
        backgroundColor: "var(--hr-surface)",
        borderColor: "var(--hr-border)",
      }}
    >
      {/* Book Cover Area */}
      <button
        type="button"
        disabled={isTrash}
        onClick={() => onOpen(book.id)}
        className="relative flex aspect-[2/3] w-full flex-col items-center justify-center overflow-hidden border-b text-center disabled:cursor-default"
        style={{
          backgroundColor: "var(--hr-bg)",
          borderColor: "var(--hr-border-subtle)",
        }}
      >
        {coverUrl && !coverFailed ? (
          <img
            src={coverUrl}
            alt={book.title}
            onError={() => setCoverFailed(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between p-3 text-left">
            <span
              className="font-mono-hr w-fit rounded border px-1.5 py-0.5 text-[9px] uppercase"
              style={{
                borderColor: "var(--hr-border)",
                color: "var(--hr-accent)",
              }}
            >
              {book.format}
            </span>
            <div>
              <BookOpen
                className="mb-2 h-5 w-5"
                style={{ color: "var(--hr-text-faint)" }}
              />
              <div className="line-clamp-3 text-xs font-semibold leading-snug">
                {book.title}
              </div>
              <div
                className="mt-1 truncate text-[10px]"
                style={{ color: "var(--hr-text-muted)" }}
              >
                {book.author || "Unknown Author"}
              </div>
            </div>
          </div>
        )}

        {/* Format badge overlay */}
        <span
          className="font-mono-hr absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase"
          style={{
            backgroundColor: "rgba(0,0,0,0.68)",
            color: "#dce0e5",
          }}
        >
          {book.format}
        </span>

        {book.is_pinned && (
          <span
            className="absolute top-1.5 right-1.5 rounded p-1"
            style={{
              backgroundColor: "rgba(0,0,0,0.68)",
              color: "var(--hr-amber)",
            }}
          >
            <Pin className="h-3 w-3" />
          </span>
        )}
      </button>

      {/* Progress hairline */}
      {!isTrash && (
        <div className="h-1 w-full" style={{ backgroundColor: "var(--hr-bg)" }}>
          <div
            className="h-full transition-all"
            style={{
              width: `${pct}%`,
              backgroundColor: isFinished
                ? "var(--hr-green)"
                : "var(--hr-accent)",
            }}
          />
        </div>
      )}

      {/* Footer Info & Actions */}
      <div className="flex flex-1 flex-col justify-between p-2.5">
        <div>
          <button
            type="button"
            disabled={isTrash}
            onClick={() => onOpen(book.id)}
            className="block w-full truncate text-left text-xs font-semibold hover:underline"
            title={book.title}
          >
            {book.title}
          </button>
          <div
            className="mt-0.5 truncate text-[11px]"
            style={{ color: "var(--hr-text-muted)" }}
          >
            {book.author || "Unknown Author"}
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-1">
          <span
            className="font-mono-hr text-[10px]"
            style={{
              color: isFinished ? "var(--hr-green)" : "var(--hr-text-faint)",
            }}
          >
            {isTrash ? formatFileSize(book.file_size) : `${pct}%`}
          </span>

          {isTrash ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onRestore?.(book.id)}
                title="Pulihkan"
                className="rounded p-1"
                style={{ color: "var(--hr-green)" }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeletePermanent?.(book.id)}
                title="Hapus Permanen"
                className="rounded p-1"
                style={{ color: "var(--hr-red)" }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="relative flex items-center gap-0.5">
              {onToggleFinished && (
                <button
                  type="button"
                  onClick={() => onToggleFinished(book.id, isFinished)}
                  title={isFinished ? "Tandai Belum Dibaca" : "Tandai Selesai"}
                  className="rounded p-1"
                  style={{
                    color: isFinished
                      ? "var(--hr-green)"
                      : "var(--hr-text-faint)",
                  }}
                >
                  <CheckCircle2 className="h-3 w-3" />
                </button>
              )}
              {onExportHdz && (
                <button
                  type="button"
                  onClick={() => onExportHdz(book.id)}
                  title="Ekspor .hdz"
                  className="rounded p-1"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  <Package className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleFavorite(book)}
                title="Favorit"
                className="rounded p-1"
                style={{
                  color: book.is_favorite
                    ? "var(--hr-amber)"
                    : "var(--hr-text-faint)",
                }}
              >
                <Star className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onTogglePinned(book)}
                title="Sematkan"
                className="rounded p-1"
                style={{
                  color: book.is_pinned
                    ? "var(--hr-accent)"
                    : "var(--hr-text-faint)",
                }}
              >
                <Pin className="h-3 w-3" />
              </button>
              {shelves.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShelfMenuOpen((v) => !v)}
                  title="Masukkan ke Rak"
                  className="rounded p-1"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  <FolderPlus className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onMoveToTrash(book.id)}
                title="Pindahkan ke Trash"
                className="rounded p-1"
                style={{ color: "var(--hr-text-faint)" }}
              >
                <Trash2 className="h-3 w-3" />
              </button>

              {shelfMenuOpen && (
                <div
                  className="absolute right-0 bottom-7 z-30 w-40 rounded border p-1 shadow-lg"
                  style={{
                    backgroundColor: "var(--hr-elevated)",
                    borderColor: "var(--hr-border)",
                  }}
                >
                  <div
                    className="px-2 py-1 text-[10px] font-semibold uppercase"
                    style={{ color: "var(--hr-text-faint)" }}
                  >
                    Tambahkan ke Rak
                  </div>
                  {shelves.map((shelf) => (
                    <button
                      key={shelf.id}
                      type="button"
                      onClick={() => {
                        onAssignShelf(shelf.id, book.id);
                        setShelfMenuOpen(false);
                      }}
                      className="block w-full truncate rounded px-2 py-1 text-left text-xs hover:opacity-80"
                      style={{ color: "var(--hr-text)" }}
                    >
                      # {shelf.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
