import { useEffect, useMemo, useState } from "react";
import {
  Award,
  BookCheck,
  Clock,
  Flame,
  Highlighter,
  Target,
} from "lucide-react";
import { formatDurationCompact, formatLocalYmd } from "../../lib/readingTracker";
import {
  type Book,
  type ReadingStatsSummary,
  getReadingStats,
} from "../../lib/tauri";

interface StatsDashboardProps {
  books: Book[];
  dailyGoalMinutes: number;
  onOpenBook: (bookId: string) => void;
}

const RANGE_PRESETS = [
  { days: 7, label: "7 Hari" },
  { days: 30, label: "30 Hari" },
  { days: 90, label: "3 Bulan" },
  { days: 180, label: "6 Bulan" },
  { days: 365, label: "1 Tahun" },
];

const HEATMAP_COLORS = [
  "var(--hr-bg)",
  "rgba(116, 173, 232, 0.25)",
  "rgba(116, 173, 232, 0.48)",
  "rgba(116, 173, 232, 0.74)",
  "var(--hr-accent)",
];

export function StatsDashboard({
  books,
  dailyGoalMinutes,
  onOpenBook,
}: StatsDashboardProps) {
  const [rangeDays, setRangeDays] = useState<number>(30);
  const [bookId, setBookId] = useState<string>("");
  const [stats, setStats] = useState<ReadingStatsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void getReadingStats(formatLocalYmd(), rangeDays, bookId || null)
      .then((res) => {
        if (!cancelled) {
          setStats(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rangeDays, bookId]);

  const maxChartSecs = useMemo(() => {
    if (!stats || stats.chart_points.length === 0) return 60;
    return Math.max(
      60,
      ...stats.chart_points.map((p) => p.duration_seconds),
    );
  }, [stats]);

  const goalPct = useMemo(() => {
    if (!stats || dailyGoalMinutes <= 0) return 0;
    return Math.min(
      100,
      Math.round((stats.today_seconds / (dailyGoalMinutes * 60)) * 100),
    );
  }, [stats, dailyGoalMinutes]);

  // Group 364 heatmap days into 52 vertical week columns (7 rows each)
  const heatmapWeeks = useMemo(() => {
    if (!stats) return [];
    const weeks: ReadingStatsSummary["heatmap"][] = [];
    for (let i = 0; i < stats.heatmap.length; i += 7) {
      weeks.push(stats.heatmap.slice(i, i + 7));
    }
    return weeks;
  }, [stats]);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">Statistik Membaca haread</h1>
          <p className="text-xs" style={{ color: "var(--hr-text-muted)" }}>
            Dihitung akurat dari sesi baca aktif lokal (SQLite) dengan jeda otomatis saat idle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={bookId}
            onChange={(e) => setBookId(e.target.value)}
            className="max-w-52 rounded border px-2 py-1 text-xs outline-none"
            style={{
              backgroundColor: "var(--hr-surface)",
              borderColor: "var(--hr-border)",
              color: "var(--hr-text)",
            }}
          >
            <option value="">Semua Buku</option>
            {books.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>

          <div className="flex gap-1">
            {RANGE_PRESETS.map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => setRangeDays(p.days)}
                className="rounded border px-2 py-1 text-[11px]"
                style={{
                  backgroundColor:
                    rangeDays === p.days
                      ? "var(--hr-selected)"
                      : "var(--hr-surface)",
                  borderColor:
                    rangeDays === p.days
                      ? "var(--hr-accent)"
                      : "var(--hr-border)",
                  color:
                    rangeDays === p.days
                      ? "var(--hr-accent)"
                      : "var(--hr-text-muted)",
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading || !stats ? (
        <div
          className="py-12 text-center text-xs"
          style={{ color: "var(--hr-text-muted)" }}
        >
          Memuat statistik membaca...
        </div>
      ) : (
        <>
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div
              className="rounded-md border p-3.5"
              style={{
                backgroundColor: "var(--hr-surface)",
                borderColor: "var(--hr-border)",
              }}
            >
              <div
                className="flex items-center justify-between text-[11px]"
                style={{ color: "var(--hr-text-muted)" }}
              >
                <span>Target Hari Ini</span>
                <Target className="h-3.5 w-3.5" style={{ color: "var(--hr-accent)" }} />
              </div>
              <div className="mt-2 text-lg font-semibold">
                {formatDurationCompact(stats.today_seconds)}
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div
                  className="h-1.5 flex-1 overflow-hidden rounded-full"
                  style={{ backgroundColor: "var(--hr-bg)" }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${goalPct}%`,
                      backgroundColor:
                        goalPct >= 100 ? "var(--hr-green)" : "var(--hr-accent)",
                    }}
                  />
                </div>
                <span className="font-mono-hr text-[10px]">{goalPct}%</span>
              </div>
            </div>

            <div
              className="rounded-md border p-3.5"
              style={{
                backgroundColor: "var(--hr-surface)",
                borderColor: "var(--hr-border)",
              }}
            >
              <div
                className="flex items-center justify-between text-[11px]"
                style={{ color: "var(--hr-text-muted)" }}
              >
                <span>Total Waktu Baca</span>
                <Clock className="h-3.5 w-3.5" style={{ color: "var(--hr-green)" }} />
              </div>
              <div className="mt-2 text-lg font-semibold">
                {formatDurationCompact(stats.total_seconds)}
              </div>
              <div
                className="mt-1 text-[10px]"
                style={{ color: "var(--hr-text-faint)" }}
              >
                Rata-rata {formatDurationCompact(stats.daily_average_seconds)}/hari aktif
              </div>
            </div>

            <div
              className="rounded-md border p-3.5"
              style={{
                backgroundColor: "var(--hr-surface)",
                borderColor: "var(--hr-border)",
              }}
            >
              <div
                className="flex items-center justify-between text-[11px]"
                style={{ color: "var(--hr-text-muted)" }}
              >
                <span>Buku Selesai</span>
                <BookCheck className="h-3.5 w-3.5" style={{ color: "var(--hr-amber)" }} />
              </div>
              <div className="mt-2 text-lg font-semibold">
                {stats.books_finished}
                <span
                  className="ml-1 text-xs font-normal"
                  style={{ color: "var(--hr-text-faint)" }}
                >
                  / {stats.books_total}
                </span>
              </div>
              <div
                className="mt-1 text-[10px]"
                style={{ color: "var(--hr-text-faint)" }}
              >
                {stats.books_in_progress} sedang dibaca
              </div>
            </div>

            <div
              className="rounded-md border p-3.5"
              style={{
                backgroundColor: "var(--hr-surface)",
                borderColor: "var(--hr-border)",
              }}
            >
              <div
                className="flex items-center justify-between text-[11px]"
                style={{ color: "var(--hr-text-muted)" }}
              >
                <span>Streak Aktif</span>
                <Flame className="h-3.5 w-3.5" style={{ color: "var(--hr-red)" }} />
              </div>
              <div className="mt-2 text-lg font-semibold">
                {stats.current_streak_days} hari
              </div>
              <div
                className="mt-1 text-[10px]"
                style={{ color: "var(--hr-text-faint)" }}
              >
                Rekor terpanjang: {stats.longest_streak_days} hari
              </div>
            </div>

            <div
              className="rounded-md border p-3.5"
              style={{
                backgroundColor: "var(--hr-surface)",
                borderColor: "var(--hr-border)",
              }}
            >
              <div
                className="flex items-center justify-between text-[11px]"
                style={{ color: "var(--hr-text-muted)" }}
              >
                <span>Pengetahuan</span>
                <Highlighter className="h-3.5 w-3.5" style={{ color: "var(--hr-purple)" }} />
              </div>
              <div className="mt-2 text-lg font-semibold">
                {stats.total_notes + stats.total_highlights}
              </div>
              <div
                className="mt-1 text-[10px]"
                style={{ color: "var(--hr-text-faint)" }}
              >
                {stats.total_notes} catatan • {stats.total_bookmarks} bookmark
              </div>
            </div>
          </div>

          {/* Native SVG Reading Trend Chart */}
          <div
            className="rounded-md border p-4"
            style={{
              backgroundColor: "var(--hr-surface)",
              borderColor: "var(--hr-border)",
            }}
          >
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-semibold">
                Durasi Membaca ({stats.bucket_granularity})
              </span>
              <span
                className="font-mono-hr text-[10px]"
                style={{ color: "var(--hr-text-faint)" }}
              >
                7 hari terakhir: {formatDurationCompact(stats.last_7_days_seconds)}
              </span>
            </div>

            {stats.chart_points.length === 0 ? (
              <div
                className="py-8 text-center text-xs"
                style={{ color: "var(--hr-text-faint)" }}
              >
                Belum ada sesi membaca pada rentang ini.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox="0 0 760 190"
                  className="h-48 w-full min-w-[520px]"
                  role="img"
                  aria-label="Grafik durasi membaca"
                >
                  {[0.25, 0.5, 0.75, 1].map((f) => {
                    const y = 158 - f * 138;
                    return (
                      <line
                        key={f}
                        x1={30}
                        y1={y}
                        x2={748}
                        y2={y}
                        stroke="var(--hr-border-subtle)"
                        strokeDasharray="3 3"
                      />
                    );
                  })}

                  {stats.chart_points.map((pt, i) => {
                    const n = stats.chart_points.length;
                    const slotW = (748 - 34) / Math.max(n, 1);
                    const barW = Math.max(4, Math.min(28, slotW * 0.65));
                    const x = 34 + i * slotW + (slotW - barW) / 2;
                    const h = Math.max(
                      pt.duration_seconds > 0 ? 3 : 0,
                      (pt.duration_seconds / maxChartSecs) * 138,
                    );
                    const y = 158 - h;
                    const showLabel =
                      n <= 12 || i === 0 || i === n - 1 || i % Math.ceil(n / 8) === 0;
                    return (
                      <g key={`${pt.start_ymd}-${i}`}>
                        <rect
                          x={x}
                          y={y}
                          width={barW}
                          height={h}
                          rx={3}
                          fill="var(--hr-accent)"
                          opacity={pt.duration_seconds > 0 ? 0.88 : 0.2}
                        >
                          <title>
                            {pt.label}: {formatDurationCompact(pt.duration_seconds)}
                          </title>
                        </rect>
                        {showLabel && (
                          <text
                            x={x + barW / 2}
                            y={176}
                            textAnchor="middle"
                            fontSize="9"
                            fill="var(--hr-text-faint)"
                          >
                            {pt.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          {/* 52-Week Activity Heatmap */}
          <div
            className="rounded-md border p-4"
            style={{
              backgroundColor: "var(--hr-surface)",
              borderColor: "var(--hr-border)",
            }}
          >
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="font-semibold">
                Peta Aktivitas Membaca (52 Minggu Terakhir)
              </span>
              <span
                className="text-[10px]"
                style={{ color: "var(--hr-text-faint)" }}
              >
                {stats.active_days} hari aktif
              </span>
            </div>

            <div className="flex gap-1 overflow-x-auto pb-1">
              {heatmapWeeks.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-1">
                  {week.map((day) => (
                    <div
                      key={day.date_ymd}
                      title={`${day.date_ymd}: ${formatDurationCompact(day.duration_seconds)}`}
                      className="h-2.5 w-2.5 rounded-[2px] border"
                      style={{
                        backgroundColor:
                          HEATMAP_COLORS[Math.min(4, Math.max(0, day.level))],
                        borderColor: "var(--hr-border-subtle)",
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* Top 10 Books Leaderboard */}
          <div
            className="rounded-md border p-4"
            style={{
              backgroundColor: "var(--hr-surface)",
              borderColor: "var(--hr-border)",
            }}
          >
            <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold">
              <Award className="h-3.5 w-3.5" style={{ color: "var(--hr-amber)" }} />
              <span>Top Buku Paling Lama Dibaca</span>
            </div>

            {stats.top_books.length === 0 ? (
              <div
                className="py-4 text-xs"
                style={{ color: "var(--hr-text-faint)" }}
              >
                Mulai membaca buku untuk melihat peringkat waktu baca Anda.
              </div>
            ) : (
              <div className="space-y-2">
                {stats.top_books.map((item, idx) => (
                  <button
                    key={item.book_id}
                    type="button"
                    onClick={() => onOpenBook(item.book_id)}
                    className="flex w-full items-center justify-between gap-3 rounded border px-3 py-2 text-left text-xs transition-colors hover:opacity-90"
                    style={{
                      backgroundColor: "var(--hr-bg)",
                      borderColor: "var(--hr-border-subtle)",
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="font-mono-hr w-5 text-center text-[11px] font-semibold"
                        style={{ color: "var(--hr-accent)" }}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-medium">{item.title}</div>
                        <div
                          className="truncate text-[10px]"
                          style={{ color: "var(--hr-text-faint)" }}
                        >
                          {item.author || "Unknown Author"} •{" "}
                          {item.percentage.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-hr shrink-0 text-[11px] font-medium">
                      {formatDurationCompact(item.total_seconds)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
