# Spec bersama — Tugas A & B (MDP)

> Dokumen ini dibaca oleh dua subagent paralel. **Jangan ubah file di luar area tugasmu.**
> Area: Tugas A = backend + item 15–30 sisa; Tugas B = frontend mobile density.

## Fakta environment
- OS Windows, PowerShell. Repo: `C:\new`. Frontend `C:\new\fe` (Next 15 App Router, React 19, TS strict).
- Backend `C:\new\be` (Next 15 route handlers, Prisma + **SQLite**, DB `be/prisma/dev.db`).
- Dev server FE port **3000**, BE port **4000** SUDAH BERJALAN — **jangan kill / jangan jalankan `next build`** (build menimpa `.next` dev server dan merusaknya).
- Verifikasi tipe: `npx tsc --noEmit -p tsconfig.json` di folder masing-masing. Harus exit 0.
- Prisma: `npx prisma generate` boleh. **Jangan** jalankan `migrate dev`/`db push` (bisa merusak data seed). Tulis SQL manual bila perlu.

## Aturan kode (wajib)
1. Ikuti struktur & gaya setempat (Bahasa Indonesia untuk teks UI, komentar singkat).
2. Komponen client wajib `'use client'`. **Nilai/konstanta yang dipakai server component taruh di file tanpa `'use client'`** (contoh kelas bug: `INBOX_TABS.find is not a function`).
3. Jangan pakai `:has()` CSS, jangan menaruh media query di dalam selector, jangan merusak aturan CSS yang sudah ada — tambahkan blok baru.
4. Setiap perubahan harus diketik benar (`tsc`), tidak boleh menyisakan import yatim.
5. Jangan menambah dependency baru tanpa izin (kecuali yang sudah terpasang: `apexcharts`, `react-apexcharts`, `lucide-react`).

## Peta navigasi yang berlaku
```
/beranda/ringkasan | /beranda/inbox | /beranda/inbox/[tab] | /beranda/aktivitas
/project/all | /project/board | /project/mywork | /project/workorders
/project/detail/[id]/[tab] | /project/workorder/wo/[id]/[tab]
/laporan | /laporan/[report]
/database/customers | /database/vendor | /database/service/[tab] | /database/documents | /database/assets
/pengaturan/[section]  (integrasi|users|workflow|org)
```
File penting: `fe/src/lib/nav.ts`, `fe/src/components/shell.tsx`, `fe/src/app/globals.css`, `fe/src/lib/inbox-tabs.ts`.

## Aturan mobile "density" (Tugas B)
Prinsip: **monitoring** — kurangi teks non-esensial di layar ≤700 px.
- Sembunyikan: deskripsi/`subtitle` halaman (`.ph p`), baris keterangan kecil (`.kpi .tr`), subtitle kartu, teks bantuan/`.note`, kolom tabel sekunder.
- Pertahankan: angka KPI, label singkat, status/badge, tanggal, nama/ID, tombol aksi.
- Implementasi **via CSS kelas** (`.hide-sm` = sembunyi ≤700px) dan/atau elemen diberi kelas, **bukan** mengubah logika data.
- Jangan menyembunyikan informasi yang dibutuhkan untuk mengambil keputusan (status, tenggat, approver).
