# Panduan Setup Infrastruktur Free Tier — **haread**

`haread` berjalan 100% offline-first menggunakan SQLite FTS5 lokal. Untuk sinkronisasi lintas perangkat, seluruh layanan cloud menggunakan **Free Tier** yang dikelola melalui **Gateway Server Rust (`haread-server`)** sehingga seluruh kredensial sensitif tetap aman di sisi server.

---

## 1. Database PostgreSQL (`database/migrations/001_initial_schema.sql`)

- Gunakan PostgreSQL gratis standar (500 MB free tier sudah sangat lega untuk metadata & catatan) melalui `DATABASE_URL`.
- Jalankan migrasi SQL di `database/migrations/001_initial_schema.sql`.
- Seluruh autentikasi dikelola secara **manual** melalui tabel `users`, `auth_sessions`, dan `auth_otps` (Argon2id password hashing + JWT access/refresh token), tanpa bergantung pada layanan auth pihak ketiga.

## 2. Gmail SMTP Gratis (OTP Login, Verifikasi Email & Send-to-Kindle)

1. Aktifkan **2-Step Verification** pada akun Google Anda.
2. Buat **App Password** (16 karakter) di halaman keamanan akun Google.
3. Isi variabel `GMAIL_SMTP_USER` dan `GMAIL_SMTP_APP_PASSWORD` pada server gateway (`haread-server`).
4. Kuota gratis Gmail SMTP mendukung hingga ~500 email/hari dan dilindungi rate limiter di Upstash Redis.

## 3. Upstash Redis Gratis (OTP TTL, Rate Limiting & Metadata Cache)

1. Buat database Redis gratis di Upstash (500.000 commands/bulan, 256 MB).
2. Isi `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN` pada server gateway.
3. Digunakan bersama `moka` L1 in-memory cache (`HybridCache`) untuk:
   - Penyimpanan kode OTP sementara (TTL 10 menit).
   - Rate-limiting pengiriman OTP & Send-to-Kindle.
   - Caching metadata buku (OpenLibrary / Google Books, TTL 7 hari) dan kamus publik.

## 4. Cloudinary Gratis (Penyimpanan Cover Buku & Avatar)

1. Buat akun Cloudinary gratis (25 credits/bulan).
2. Ambil `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, dan `CLOUDINARY_API_SECRET`.
3. `haread-server` menerbitkan **Signed Upload Parameters** (SHA-256 signature) agar client dapat mengunggah cover buku langsung ke Cloudinary dengan optimasi otomatis (`w_400,c_limit,f_auto,q_auto`).

## 5. Cloudflare R2 Gratis (Penyimpanan File Buku Biner)

1. Buat bucket di **Cloudflare R2** (gratis **10 GB storage** dan **0 biaya egress**).
2. Buat R2 API Token (Object Read & Write pada bucket `haread-books`).
3. Isi `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, dan `R2_ENDPOINT`.
4. Alternatif sinkronisasi file buku lain tetap tersedia: **WebDAV** dan **Local Folder Sync**.
