# MDP — Management Data Project · Rapid Network

Aplikasi manajemen data project untuk **PT Media Cepat Indonesia (Rapid Network)**.
Desain dan alur mengikuti `index.html` (prototype), data diisi dari folder `seed/` (Google Sheets)
dan profil perusahaan `COMPRO RAPID NETWORK 2026.pdf`.

| Folder | Isi | Port |
| --- | --- | --- |
| `fe/` | Frontend Next.js 15 + React 19 (App Router, TypeScript) | 3000 |
| `be/` | Backend & API Next.js Route Handlers (TypeScript) + Prisma/SQLite | 4000 |

---

## 1. Menjalankan aplikasi

### Prasyarat
- Node.js 20+ (diuji pada Node 24)
- npm

### Backend (`be/`)
```powershell
cd be
npm install
npm run setup      # prisma generate + db push + seed data dari folder seed/
npm run dev        # http://localhost:4000
```

### Frontend (`fe/`)
```powershell
cd fe
npm install
npm run dev        # http://localhost:3000
```
Frontend mem-proxy request `/api/*` ke backend (`API_URL` di `fe/.env.local`, default `http://localhost:4000`).

> Jalankan dua terminal: satu untuk `be`, satu untuk `fe`.

### Akun demo (password semua: `rapid123`)
| Email | Role | Hak |
| --- | --- | --- |
| `admin@rapid.net.id` | Admin | Akses penuh & pengaturan |
| `director@rapid.net.id` | Director | Lihat seluruh data, approve |
| `manager@rapid.net.id` | Manager | Kelola project, WO, task, survey, dokumen |
| `staff@rapid.net.id` | Staff | Kerjakan task, isi survey, baca data |

### Perintah penting
| Perintah | Lokasi | Fungsi |
| --- | --- | --- |
| `npm run db:seed` | be | Seed ulang dari data seed |
| `npm test` | be | Smoke test API (26 cek: auth, role, CRUD, approval) |
| `npm run build` | be / fe | Build produksi |
| `npm run typecheck` | fe | Cek tipe TypeScript |

---

## 2. Ringkasan data seed

| Sumber | Isi di MDP |
| --- | --- |
| `CLIENT.html` | 112 pelanggan, 589 layanan (SID), 31 layanan aktif bernama |
| `WORK ORDER.html` | 305 work order (276 DONE, 29 PROGRESS) dengan kategori, PIC, alamat, teks surat WO |
| `TEK/KOM/INF/OPS.html` | 72 task divisi (TEK 62, KOM 4, INF 6, OPS 0) |
| `DATA.html` | Katalog layanan (RIXID, RIXGG, IPTX, COLO, DF, XC, LLDC, LLIC, VAS…), produk, site, vendor |
| Compro PDF | Profil, visi/misi, izin, kantor cabang, SLA |

**Definisi Project:** satu project = satu pelanggan + satu site, berisi layanan (SID), work order,
survey, task divisi, dokumen, approval, dan aktivitas.

**Nomor otomatis**
- Work order: `WO/{BR}/{YYYY}/{ROMAN}/{SEQ}` — lanjut dari data sheet
- Project: `PRJ-2026-{SEQ}` · Survey: `SRV/{BR}/{YYYY}/{SEQ}` · Dokumen: `{TYPE}/{YYYY}/{MM}/{SEQ}`

**Status Work Order & transisi**
```
draft → progress | done
progress → done | menunggu_approval
menunggu_approval → progress | done | revisi
revisi → progress | draft
done → (final)
```
Progress project = persentase work order berstatus DONE.

---

## 3. Modul aplikasi (= menu & flow `index.html`)

| Menu | Isi |
| --- | --- |
| Dashboard | Overview (KPI, status WO, WO per bulan, WO terbaru, approval), Pekerjaan Saya, Notifikasi, Ringkasan Approval, Delivery Overview, Performa Tim |
| Project | Semua Project / Project Saya (list + board), detail project (pipeline, milestone, WO, task, dokumen, survey, approval, aktivitas), Aktivitas |
| Work Order | Daftar WO (filter status/kategori/divisi/tanggal), buat WO baru (nomor otomatis), detail WO: ringkasan, task divisi (board), dokumen, survey, approval, **surat WO** |
| Task | Semua task, board divisi (TEK/KOM/INF/OPS), task saya; ubah status & PIC |
| Database | Customers (+detail), Work Orders, Dokumen, Survey, Layanan (katalog/SID/produk), Branches, Vendor, Aset |
| Approval | Daftar menunggu (setujui/tolak 2 tahap), riwayat, ajukan approval WO TRIAL/BOD/DISMANTLE/ISOLIR |
| Laporan | Performa project, delivery, task, approval, customer, dokumen, aset, log aktivitas (ekspor CSV & print) |
| AI Delivery Bot | Tombol mengambang di kanan bawah **dan** menu Pengaturan → AI Delivery Bot. Menjawab dari data MDP: ringkasan status WO, task overdue, approval menunggu, WO progres terlama, dokumen belum lengkap, draf WO, laporan harian, atau detail nomor WO tertentu. Hanya baca (tidak mengubah/menyetujui), jawaban menyertakan referensi & waktu data. |
| Pengaturan | Umum (profil perusahaan), Pengguna & Role, Hak akses & scope, Alur & approval, Konfigurasi nomor, AI Delivery Bot, Notifikasi, Audit |

---

## 4. Keamanan

- Login email + password (bcrypt), sesi cookie **HttpOnly** bertanda tangan HMAC, umur 12 jam.
- Otorisasi per role di backend (`be/src/lib/permissions.ts`): modul × aksi (read/create/update/delete/submit/approve/export/generate).
- Validasi input dengan Zod, error ditampilkan per field.
- Rate limit login (5 percobaan / 10 menit / IP).
- Setiap perubahan data dicatat pada log aktivitas.

---

## 5. Struktur & API

```
be/
  prisma/schema.prisma        # skema database
  prisma/seed.ts              # seeder (data seed → SQLite)
  src/seed/*.json             # data seed terstruktur (customer, WO, task, teks surat WO)
  src/lib/                    # db, session, permissions, validators, serializers
  src/app/api/...             # REST API
  scripts/smoke-test.ts       # smoke test API
fe/
  src/app/(app)/...           # halaman aplikasi (protected)
  src/app/login               # halaman masuk
  src/components/             # UI (shell, tabel, form, modul)
  src/lib/                    # api client, auth, format, types
```

| Method & path | Fungsi |
| --- | --- |
| POST `/api/auth/login` · `/api/auth/logout` | Sesi |
| GET `/api/auth/me` | User, permission, scope |
| GET `/api/dashboard` | KPI & ringkasan dashboard |
| GET `/api/work-orders` · `/api/work-orders/{id}` | Daftar & detail WO |
| POST `/api/work-orders/create` | Buat WO (nomor otomatis, project otomatis, task awal per divisi) |
| PATCH `/api/work-orders/{id}/status` | Transisi status (validasi) |
| GET `/api/work-orders/{id}/text` | Surat WO |
| GET `/api/projects` · `/api/projects/{id}` | Daftar & detail project |
| POST `/api/projects/update` · PATCH `/api/projects/{id}` | Buat / ubah project |
| GET `/api/tasks` · POST `/api/tasks/create` · PATCH `/api/tasks/{id}` | Task |
| GET `/api/surveys` · POST `/api/surveys/create` · PATCH `/api/surveys/{id}` | Survey (submit/approve/return) |
| GET `/api/documents` · POST `/api/documents/create` | Dokumen |
| GET `/api/approvals` · PATCH `/api/approvals/{id}` | Approval 2 tahap |
| GET/POST/PATCH `/api/customers`, `/api/assets`, `/api/users`, `/api/settings` | Data master |
| GET `/api/ai` · POST `/api/ai` | Delivery Bot: daftar saran & jawaban berbasis data (read-only) |
| GET/PATCH `/api/settings` | Baca & simpan konfigurasi |
| GET `/api/reports?type=…` | Laporan |

---

## 6. Catatan data
- Status WO mengikuti sumber: **276 DONE, 29 PROGRESS** (termasuk WO tanpa teks surat).
- Divisi OPS belum punya entri task pada sheet sumber → tampil dengan empty state.
- Kolom PO/MSA/FAB pada sheet hanya berisi centang sebagian; dokumen yang tidak ada ditandai **belum**.
- Survey dibentuk dari jejak riwayat "Survei" pada surat WO; aset dari daftar kebutuhan alat pada surat WO.
