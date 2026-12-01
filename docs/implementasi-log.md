# Log Implementasi — 30 Rekomendasi & Mobile

## Ringkasan status

| Kelompok | Status |
|---|---|
| Item 1–14 (navigasi & deduplikasi) | ✅ selesai & terverifikasi |
| Item 15–30 (notifikasi, sync, AI, laporan) | 🔄 dikerjakan paralel (backend) |
| Mobile density (≤700 px) | ✅ selesai & terverifikasi |
| Perbaikan temuan mobile | ✅ (lihat bawah) |

## Perbaikan setelah review mobile

| Temuan | Perbaikan | File |
|---|---|---|
| Tabel & kartu tampil bersamaan di `/database/customers` | `.tw-desktop` disembunyikan ≤960 px; kartu jadi satu-satunya tampilan | `shell.tsx`, `globals.css` |
| Skeleton lebar tetap meluap saat loading | `width: 360/480` → `maxWidth` di semua skeleton project/WO | `project-page.tsx`, `work-order-detail.tsx`, `project/detail/[id]/[tab]/page.tsx` |
| Hipotesis "`/api/work-orders` 500" | **Tidak terbukti** — dengan sesi login endpoint mengembalikan 200 (uji ulang di browser: 200) | — |
| `/project/workorders` tanpa header | Halaman memang tidak memakai `PageHeader`; tidak ada yang rusak | — |

## Utilitas CSS mobile (dipakai lintas halaman)

- `.hide-sm` — sembunyikan ≤700 px (subtitle halaman, desc `Empty`, hint laporan, `.note` bantuan, timestamp aktivitas).
- `.clamp-sm` — potong 1 baris dengan elipsis di ≤700 px.
- `.tw-desktop` — tabel desktop disembunyikan ≤960 px (kartu mobile menggantikan).
- `.hide-mobile` — aksi sekunder (Muat ulang, Hapus) disembunyikan ≤960 px.

## Hasil ukur (390 × 844)

| Halaman | Overflow horizontal |
|---|---:
| Beranda / Ringkasan | 0 |
| Project (semua / papan / WO / task) | 0 |
| Laporan | 0 |
| Database Customer & Aset | 0 |
| Detail Project | 0 |
| Inbox & Approval | 0 |

Kartu mobile (`.mcard`): 15 baris pada `/database/customers`; tabel desktop tidak dirender di mobile.

---

## Verifikasi backend pasca-perbaikan (27 Nov 2026)

Masalah awal: subagent membuat "hydrator" runtime untuk memuat ulang Prisma client, sehingga
`Notification`/`SyncLog`/`AiLog` gagal (500) dan bahkan sempat ada error sintaks.

**Perbaikan yang saya lakukan:**
1. `npx prisma generate` (schema sudah memuat 3 model baru).
2. Terapkan DDL SQLite manual `prisma/manual/001..006.sql` ke `prisma/dev.db` (idempoten) →
   tabel `Notification`, `SyncLog`, `AiLog` + kolom `Service.price/sla`, `WorkOrder.vendorId`,
   `Customer.npwp/picName/picPhone` **ada**.
3. Ganti hydrator di `be/src/lib/safe.ts` dengan akses Prisma biasa (`newModelDelegate` + `withNewModel`)
   dan **pertahankan** `tolerateMissing` agar fitur baru tetap degradasi rapi bila DB lama.

**Hasil uji endpoint (sesi Manager):**

| Endpoint | Status |
|---|---|
| `GET /api/notifications` | 200 |
| `GET /api/branches` | 200 |
| `GET /api/services` | 200 |
| `GET /api/integrations/sheets` · `/log` | 200 · 200 |
| `GET /api/integrations/sheets/export?entity=work_order` | 200 |
| `POST /api/integrations/sheets/import` | 200 (`applied/skipped/conflicts` + tercatat di `SyncLog`) |
| `GET /api/reports?type=project` | 200 |
| `GET /api/reports?type=nope` | **400** (validasi registry bekerja) |
| `GET /api/reports/export?type=project&format=csv` | 200 |
| `POST /api/ai` | 200 |

`tsc` backend: exit 0.

**Belum ada (dengan sengaja):** koneksi nyata ke Google Spreadsheet (butuh kredensial OAuth + Apps Script
yang dipublikasikan) dan LLM eksternal untuk AI. Fondasi API + contoh `Code.gs` sudah tersedia; keduanya
butuh keputusan/kredensial dari pemilik sistem.

---

## Koreksi laporan subagent backend (27 Nov 2026)

Beberapa klaim di laporan subagent **tidak konsisten** dengan kondisi sebenarnya; berikut yang terverifikasi:

| Klaim subagent | Kenyataan |
|---|---|
| "Catatan #2: client Prisma di DB dev sudah memuat model baru & kolom baru sudah ada" | Saat saya periksa, tabel `Notification` **belum ada** (`The table main.Notification does not exist`) dan model baru tidak dikenal client. Setelah `prisma generate` + menerapkan `prisma/manual/001…006.sql`, baru berfungsi. |
| "Hydrator client Prisma" di `safe.ts` | Tidak diperlukan dan sempat menyebabkan 500. Saya ganti dengan akses Prisma biasa (`newModelDelegate` / `withNewModel`). |
| "SQL manual tidak dijalankan" | Saya **jalankan** ke `prisma/dev.db` (idempoten) karena tanpa itu fitur 500. |
| "`POST /api/ai/apply` 200" | Saat saya uji: **400** untuk payload kosong (sesuai validasi). Endpoint ada dan merespons. |
| "Log di `%TEMP%\opencode\be-dev-*.log`" | File ada, tetapi isinya lama (peringatan import saat saya sedang mengedit `safe.ts`). Bukan kondisi akhir. |

**Terverifikasi akhir:** `GET/POST /api/ai` 200 (balasan membawa 6 `actions`), `GET /api/notifications` 200 (1 unread),
`GET /api/integrations/sheets/export?entity=task` 200 (74 baris), `tsc` BE & FE exit 0.

**Catatan operasional:** repo ini punya riwayat `.next` yang mudah rusak bila `next build` dijalankan
bersamaan dengan `next dev`. Untuk verifikasi, gunakan `tsc` + uji endpoint, bukan `next build` saat dev aktif.
