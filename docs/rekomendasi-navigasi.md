# Rekomendasi Navigasi & Struktur MDP

Audit: navigasi `fe/src/components/shell.tsx`, routing `fe/src/app/(app)`, API `be/src/app/api`, skema `be/prisma/schema.prisma`.

---

## 1. Temuan utama (kenapa menu terasa berlebih)

| # | Masalah | Bukti di kode |
|---|---------|---------------|
| M1 | Approval muncul di **4 tempat** | Sidebar `Approval` (`/approval/list`, `/approval/history`), Dashboard `Ringkasan Approval`, tab Approval di Project dan WO. |
| M2 | "Project Saya" = "Task Saya" | `/dashboard/mywork` dan `/task/mine` membaca himpunan data yang sama (task milik user). Project Saya hanya turunan. |
| M3 | Dua halaman laporan untuk 8 laporan sama | `components/report.tsx` dan `components/reports.tsx` — daftar `REPORTS` identik, dua implementasi. |
| M4 | Halaman laporan tidak konsisten | Nav memakai `/report/*`, halaman pakai `ReportsView`; `ReportView` praktis mati. |
| M5 | Dua komponen detail project | `project-detail.tsx` dan `project-page.tsx` — dua daftar tab berbeda (7 vs 11 tab). |
| M6 | Tab project ≠ tujuan aplikasi | Ada Board, Timeline, Calendar (duplikat `/task/board`), padahal tidak ada `report`/`spreadsheet` per project. |
| M7 | Tingkatan info tercampur di satu sidebar | Template, master data, transaksi, analitik, dan pengaturan semua sejajar satu level. |
| M8 | Pengaturan tidak bisa di-custom per role | Sidebar statis; `permissions.ts` tidak dipakai untuk menyusun menu → Staff melihat semua menu. |
| M9 | 6 halaman hanya placeholder | `quickQuote`, `master-data`, `master-vlan`, `templates`, `reports`, `integrations` — route aktif, isi kosong. |
| M10 | Tidak ada satu pun kode spreadsheet/AppScript | `grep` appscript/spreadsheet/gsheet = 0 hasil. Fitur #6 belum ada. |
| M11 | AI hanya regex read-only | `be/src/app/api/ai/route.ts` = keyword matching. Tidak bisa CRUD; label "hanya baca" sudah benar tapi belum sesuai target. |
| M12 | Notifikasi bukan entitas | Notifikasi = "approval pending" diulang. Tidak ada tabel `Notification`. |
| M13 | Vendor tidak terhubung | `Vendor` di schema tidak punya relasi ke `WorkOrder` (hanya `vendorCode` string bebas). |
| M14 | Layanan tanpa inventori | `Service` master tanpa harga/SLA; `customer`/`branch` menu tidak bisa jawab "berapa layanan X di cabang Y". |
| M15 | Work Order adalah pusat data tapi tidak di sidebar | WO hanya masuk lewat tab Project atau `/database/workorders`. |
| M16 | Command "Buat" hanya satu pintu | Tombol `Buat` selalu → `/database/workorders?new=1`. |

---

## 0. Status implementasi

Fase 1 (item **1–14**) sudah dikerjakan dan diverifikasi di browser:

- Sidebar 6 menu dengan filter role (`src/lib/nav.ts`), terbukti: Manager/Admin melihat **Pengaturan**, Staff tidak.
- Beranda (`/beranda/ringkasan`), Perlu Tindakan sebagai inbox (`/beranda/tindakan`), Aktivitas (`/beranda/aktivitas`).
- Papan Stage 13 kolom (`/project/board`), Task Saya (`/project/mywork`), Work Order (`/project/workorders`).
- Laporan satu pintu: indeks `/laporan` + detail `/laporan/[report]`; `ReportView` duplikat dihapus.
- Detail project 6 tab; `project-detail.tsx`, `projects.tsx`, `reports.tsx` dihapus.
- Pengaturan di `/pengaturan/{integrasi,users,workflow,org}`; "Surat WO" jadi tombol di header WO.
- Tombol **Buat** kontekstual (`create-button.tsx`).

Belum dikerjakan: item **15–30** (schema Notification, vendor FK, AI CRUD, Spreadsheet/AppScript).

### Catatan teknis

- Redirect rute lama memakai `window.location.replace` (client-side) supaya tidak reset state sesi.
- Bug aturan Hooks ditemukan & diperbaiki: `SettingsView` dan `InboxView` kini tidak lagi melakukan return sebelum semua hooks.

## 2. Struktur menu target (6 menu)

```
🏠 Beranda
   ├─ Ringkasan             (KPI + antrian kerja personal + onboarding)
   ├─ Perlu Tindakan        (approval pending + task jt + dokumen kurang  → satu inbox)
   └─ Aktivitas             (log global; filter per project/user)

📁 Project
   ├─ Semua & Detail Project
   │   ├─ Ringkasan   ├─ Work Order   ├─ Task   ├─ Dokumen
   │   ├─ Approval    ├─ Aktivitas    └─ Laporan (per project)
   ├─ Papan Stage           (monitoring stage, kanban 13 stage + aging)
   ├─ Task Saya
   └─ Work Order            (entitas utama, dinaikkan ke menu)

📊 Laporan
   └─ Satu halaman semua laporan + semua ekspor/generate (termasuk shortcut "sync ke Spreadsheet")

🗄️ Database            (master data saja, tanpa transaksi)
   ├─ Customer   ├─ Vendor   ├─ Layanan   ├─ Dokumen   └─ Aset

🤖 Asisten AI            (CRUD by chat, baca-saja untuk dump & laporan)

⚙️ Pengaturan
   ├─ Profil & Integrasi    (AI, Spreadsheet/AppScript, Notifikasi, Audit)
   ├─ Pengguna & Role
   ├─ Alur Workflow & Numbering
   └─ Branding Perusahaan
```

### Sidebar per role (dari `permissions.ts`)

| Menu | Director | Manager | Staff | Admin |
|---|---|---|---|---|
| Beranda | ✅ | ✅ | ✅ | ✅ |
| Project | ✅ | ✅ | ✅ (hanya project yg di-assign) | ✅ |
| Laporan | ✅ | ✅ | — (hanya per project) | ✅ |
| Database | ✅ (baca) | ✅ | ✅ (baca Customer) | ✅ |
| Asisten AI | ✅ (baca) | ✅ (CRUD) | ✅ (draft, butuh approve) | ✅ |
| Pengaturan | ✅ (integrasi) | — | — | ✅ |

---

## 3. 30 Rekomendasi

### Fix cepat — setelah ini efeknya paling terasa (1–10)

1. **Sidebar 7 → 6 menu.** Hapus `Approval` sebagai menu utama; jadikan tab di Project + inbox di Beranda.
2. **Gabung `/task/*` (All · Board · Mine) → `${project}/Papan Stage` (Button Board) dan `/mywork`.**
3. **Gabung Dashboard 6 tab → Beranda 1 halaman:** Ringkasan, Perlu Tindakan, Aktivitas.
4. **Gabung "Project Saya" dan "Task Saya" jadi satu: "Update Saya".**
5. **Satukan 2 halaman laporan:** semua dari `/laporan` + "Per Project" di detail project.
6. **Hapus halaman placeholder** (`quickQuote`, `master-data`, `master-vlan`, `templates`, `reports`, `integrations` → belum ada isinya). Cek *route* mati.
7. **Sidebar mengikuti role.** Staff tidak melihat `Laporan`, `Pengaturan`, AI baca (baca saja) — pakai menu map backend.
8. **Tab project 11 → 7:** Ringkasan · Work Order · Task · Dokumen · Approval · Aktivitas · Report. (pindah Board/Timeline ke `Papan Stage`, Calendar → Work Order timeline, Survey → tab di WO atau master Layanan, Assets → master Aset.)
9. **Tab `Surat WO`** tidak masuk tab utama → tombol "Cetak Surat" di header WO.
10. **Tombol `Buat` → menu kontekstual:** di Project → "Work Order"; di Database → "Customer"; di Beranda → dropdown (Project / WO / Customer).

### Struktur data & duplikasi (11–20)

11. **Hapus `ReportsView` atau `ReportView` — sisakan satu.** `ReportView` tidak dipakai → hapus beserta route `/report` lama.
12. **Satu `ProjectDetailView`.** Hapus `project-detail.tsx` (versi 7 tab) + `projects.tsx` + `project-page.tsx` → satu komponen `project-tabs.tsx` yang sudah ada.
13. **Hapus `database/workorders`** sebagai menu. Work Order pusatnya di `/project/work-orders` dan tetap bisa dibuka dari Project.
14. **Approval jadi satu inbox** (`ref` menyimpan kind project/WO/dokumen). Hapus halaman `/approval/history` — jadi filter status di inbox.
15. **Notifikasi senyawa:** notifikasi bukan "daftar approval pending"; buat tabel `Notification` (approval-requested, approval-decided, task-overdue, doc-missing, WO-DONE, sync-failed) + halaman "Notifikasi".
16. **Buat `Vendor` punya relasi ke `WorkOrder`** (`vendorId` FK): WO → vendor, bukan `vendorCode` string. Menu vendor bisa lihat WO terkait.
17. **Layanan jadi master lengkap:** `Service` + harga, SLA, kategori produk, status aktif. Halaman Layanan: katalog · per cabang · per customer.
18. **Master Customer punya NIK/branch/industry** — sekaligus menyatukan halaman `customer/[id]` dengan tab Project/Layanan.
19. **Branches pindah ke Pengaturan** (bukan Database) — master organisasi.
20. **Audit otomatis dari `Activity`:** semua tulisan lewat `logActivity()` di service layer (bukan manual per route), supaya laporan & AI punya satu sumber jejak.

### Integrasi (21–30)

21. **Rancang endpoint `/api/integrations/sheets/export?entity=wo`** (data + header + meta) — fondasi AppScript sync.
22. **AppScript sheet template bi-directional:** kolom `__id` (server id) plus `__syncedAt`, `__status` (synced/pending/conflict). Script `onEdit` → POST `/api/integrations/sheets/import`.
23. **Peta `entity → kolom`** satu sumber: `be/src/lib/sheet-map.ts` (work_order, task, document, asset, customer). Export & import pakai peta yang sama.
24. **Endpoint import idempoten + konflik eksplisit:** kalau `__syncedAt` beda → kembalikan status `conflict` + `sheets writeback`, jangan menimpa diam-diam.
25. **Halaman `/integrasi/spreadsheet`**: input Spreadsheet ID, tombol **Test koneksi**, **Sync sekarang**, **Lihat log sync** (success/failed per entity), **Jadwal otomatis** (cron 15 menit via Apps Script trigger). *Jangan simpan key di frontend.*
26. **Ganti AI regex → LLM + tool-calling** (`/api/ai/tools`: `search_entity`, `get_record`, `create_*`, `update_*`, `approve_preview`, `export`). Prompt builder menyertakan schema + role.
27. **Guardrail CRUD AI:** semua write = *draft* (`pending_ai`), wajib konfirmasi UI; action `approve` & `delete` untuk AI diblok; rate limit token/user/hari (sudah ada di settings).
28. **Audit AI:** tabel `AiLog` (question, tool calls, changed ids, user, created_at) → bisa di-review di Pengaturan → Audit.
29. **"Laporan apa yang bisa digenerate?"** → satu *report registry* (`be/src/lib/reports.ts`) → dipakai UI Laporan, AI ("buat laporan performa project Q3"), dan sync spreadsheet. Semua laporan punya format JSON/CSV/PDF.
30. **Satu tombol Ekspor → menu:** CSV · Excel · PDF · **Kirim ke Spreadsheet** (per tabel yang sedang dibuka) — menghilangkan kebutuhan per-tabel CSV manual yang sekarang terpisah-pisah di `RemoteTable`.

---

## 4. Peta lama → baru (untuk redirect 301 internal)

| Lama | Baru |
|---|---|
| `/dashboard/mywork`, `/task/mine` | `/beranda/update-saya` |
| `/dashboard/*` | `/beranda/*` |
| `/task/all`, `/task/board` | `/project/board` (Papan Stage) |
| `/approval/list` | `/beranda/tindakan` (inbox) |
| `/approval/history` | Inbox → filter "Selesai" |
| `/report/*` | `/laporan/*` |
| `/database/workorders` | `/project/work-orders` |
| `/database/branches` | `/pengaturan/cabang` |
| `/database/customer/[id]/{projects,services}` | tetap; tab Overview tetap |
| `/project/detail/[id]/board` | `/project/board?project=id` |
| `/project/detail/[id]/calendar` | `/project/workorders?view=timeline` |
| `/project/detail/[id]/survey`, `/assets` | Tab di WO / master Aset |

## 5. Urutan eksekusi

1. **Minggu 1** — item 1–10 (navigasi, sidebar per role, hapus halaman mati, tombol Buat).
2. **Minggu 2** — item 11–14 (satu halaman per fungsi: project, laporan, approval).
3. **Minggu 3** — item 15–20 (schema: Notification, vendor FK, layanan, activity).
4. **Minggu 4** — item 21–25 (Spreadsheet/AppScript, dua arah).
5. **Minggu 5–6** — item 26–30 (AI tool-calling CRUD, registry laporan, ekspor terpadu).
