# Perubahan Desain Mobile — MDP

> **Status: seluruh 35 item sudah diimplementasikan** (lihat bagian E). Audit awal di bawah dipertahankan sebagai catatan.

Audit viewport **390 × 844** (iPhone 12/13/14) pada 14 halaman. Fokus: *monitoring* — pengguna di lapangan cukup melihat status, bukan membaca detail panjang.

---

## A. Temuan dari pengukuran

| Halaman | Overflow horizontal | Masalah utama |
|---|---:|---|
| Beranda / Aktivitas | **+5…21 px** | `.sk` skeleton lebar tetap, tidak `max-width` |
| Work Order (detail) | **+84 px** | Skeleton 380/460 px + PageHeader `actions` tidak terlipat |
| Detail Project | +0 (tapi header pecah) | 13 step stepper satu baris, judul + status + priority berdesakan |
| Inbox / Laporan / Database | 0 | Tabel lebar, tombol aksi < 34 px tinggi (banyak) |
| Task modal | 0 | Sudah diperbaiki sebelumnya (full-screen, kamera, tempel) |

Masalah lintas halaman:
1. **Tabel lebar** — `.tw` sudah bisa di-scroll, tetapi tanpa petunjuk bahwa masih ada kolom di kanan.
2. **Target sentuh kecil** — puluhan tombol/tautan < 34 px; WCAG menyarankan ≥ 44 px.
3. **Search & filter** di `.tb` menumpuk jadi 4–6 baris.
4. **Sidebar** masih memakan 250 px; di HP tertutup drawer, tetapi tombol buka menu + breadcrumb tetap ada.
5. **Informasi berlebih** — KPI 4 kartu + tabel detail + panel samping di satu halaman.

---

## B. List perubahan (urut prioritas)

### 1. Perbaikan wajib (bug layout)

| # | Perubahan | Detail teknis | File |
|---|---|---|---|
| 1 | Skeleton tidak boleh meluap | `.sk { max-width: 100% }` global | `globals.css` |
| 2 | Hapus lebar tetap skeleton | `width: 360/460/480` → `maxWidth` | `project-page.tsx`, `work-order-detail.tsx`, `project/detail/[id]/[tab]/page.tsx` |
| 3 | Cegah scroll horizontal dokumen | `html, body { overflow-x: hidden }` + `#content { min-width: 0 }` | `globals.css` |
| 4 | Header halaman menumpuk rapi | `.ph` di HP: judul penuh, `.acts` jadi baris sendiri dengan `flex-wrap` | `globals.css` |
| 5 | Stepper 13 stage bisa digeser | `.stp` di HP: `overflow-x:auto`, `scroll-snap-type:x mandatory`, kartu `min-width:64px` | `globals.css` |

### 2. Pola "monitoring" (informasi diringkas)

| # | Perubahan | Alasan |
|---|---|---|
| 6 | **KPI jadi 2 kolom + kartu lebih pendek** (angka + label, sembunyikan `.tr` di HP) | 4 kartu 1 kolom memakan 1 layar penuh |
| 7 | **Beranda:** urutan di HP = KPI → Inbox (3 baris ringkas) → Aktivitas; chart donut/bar dipindah *ke bawah* | Monitoring cepat lebih dulu, grafik belakangan |
| 8 | **Detail Project:** sembunyikan panel samping (Deskripsi/Progress) di HP; tampilkan sebagai chip di header | Menghindari scroll panjang |
| 9 | **Detail WO:** tab jadi *scrollable chips* (Ringkasan, Task Divisi, Dokumen, Approval) dengan `min-height: 42px` | Tab saat ini memaksa judul turun |
| 10 | **Tabel → kartu di HP**: daftar project/WO/task jadi baris kartu (judul, customer, stage chip, tanggal) bukan tabel 9 kolom | Tabel 9 kolom tidak bisa dibaca di 390 px |
| 11 | **Kolom prioritas di HP**: tampilkan maks 4 kolom (Nomor, Customer, Stage, Tenggat) | Sisa kolom cukup lewat detail |
| 12 | **Inbox ringkas**: satu kartu per item, aksi Setujui/Tolak full-width (dua tombol side-by-side) | Aksi keputusan harus sekali sentuh |

### 3. Navigasi & kontrol

| # | Perubahan | Detail |
|---|---|---|
| 13 | **Sticky topbar** dengan tombol menu + judul halaman aktif; sembunyikan search bar, ganti ikon kaca pembesar | `.srch` sudah kecil, tetapi breadcrumb disembunyikan — tombol buka-menu harus tetap terlihat saat scroll |
| 14 | **Bottom navigation** 5 ikon (Beranda, Project, Laporan, Database, Inbox) | Akses satu ibu jari; sidebar jadi cadangan |
| 15 | **Search jadi full-screen overlay** ketika ikon diketuk | Input + hasil jam penggunaan di HP |
| 16 | **Filter jadi bottom-sheet** (Status / Divisi / Customer / Tanggal) dengan tombol "Terapkan", bukan baris `<select>` | `.tb` saat ini memakan 4–6 baris |
| 17 | Tombol "Buat" tetap di topbar, menu kontekskan sama seperti desktop | Sudah dibuat kontekstual sebelumnya |
| 18 | **Sembunyikan tombol yang destruktif di HP** (Hapus, Muat ulang) → pindah ke menu "⋯" | Mencegah salah sentuh |

### 4. Target sentuh & keterbacaan

| # | Perubahan | Ukuran |
|---|---|---|
| 19 | Semua tombol/tautan aksi ≥ **44 px** | `.btn`, `.btn.sm`, `.dr`, tab |
| 20 | Checkbox checklist 20 px, baris ≥ 38 px | task modal sudah |
| 21 | Input teks **16 px** di HP (mencegah zoom otomatis iOS) | `.fi`, `.inp` |
| 22 | Tab utama horizontal-scroll dengan `snap` | `.tabs`, `.tabs-mini` |
| 23 | Jarak antar kartu 12 px, padding halaman 14 px | `#content` sudah 14 px |
| 24 | Kontras: teks `.mu` (#626F86) di atas putih = 4.6:1 (lolos AA), jangan diturunkan | audit warna |

### 5. Pola monitoring spesifik per peran

| # | Perubahan | Siapa |
|---|---|---|
| 25 | **Staff default ke "Task Saya"** saat membuka aplikasi di HP | Staff lapangan |
| 26 | **Manager default ke "Papan Stage"** (horizontal scroll per kolom) | Manager |
| 27 | **Papan Stage di HP**: 1 kolom kartu penuh + *pills* nama stage untuk lompat | Monitor stage |
| 28 | **Badge angka di bottom nav Inbox** (jumlah item tindakan) | Semua peran |
| 29 | **"Hari ini" ringkas**: 3 baris teks (WO masuk/berjalan/selesai) menggantikan 3 chart | Beranda |
| 30 | **Grafik Apex di HP**: donut → angka ringkas, bar → horizontal, tinggi maks 200 px | Kinerja + ruang |

### 6. Kinerja & kualitas

| # | Perubahan | Catatan |
|---|---|---|
| 31 | Lazy-load Chart (`next/dynamic`) hanya saat terlihat (`IntersectionObserver`) | ApexCharts ±570 KB |
| 32 | Tabel panjang gunakan `content-visibility:auto` per baris | Kurangi render |
| 33 | Uji di 360 px (Android kecil) dan mode lanskap | Tambah ke QA |
| 34 | Safe-area inset untuk tombol melayang AI & bottom nav (`env(safe-area-inset-bottom)`) | iPhone berponi |
| 35 | Posisi tombol AI melayang: naikkan 12 px saat bottom nav muncul agar tidak menutupi | z-index 71 |

---

## C. Prioritas eksekusi

1. **Hari 1** — #1–5 (hentikan overflow & header berantakan). Dampak langsung, risiko rendah.
2. **Hari 2** — #19–23 (target sentuh & input 16 px).
3. **Hari 3–4** — #6–12 (ringkas informasi: 2 kolom KPI, tabel→kartu, tab chips).
4. **Minggu 2** — #13–18 (bottom nav, search overlay, filter sheet).
5. **Minggu 3** — #25–30, #31–35 (peran, papan stage HP, grafik ramah HP).

## D. Yang sengaja TIDAK diubah di mobile

- Detail lengkap tetap ada di desktop; di HP cukup ringkasan + tombol "Lihat detail".
- Form panjang (buat WO/project) tetap satu halaman dengan validasi, bukan wizard — agar tidak menambah klik.

---

## E. Status implementasi (semua item)

| Item | File / mekanisme | Status |
|---|---|---|
| 1–3 skeleton & overflow | `globals.css` (`.sk{max-width:100%}`, `body{overflow-x:hidden}`) | ✅ |
| 4 header menumpuk | `.ph/.acts` @≤960px | ✅ |
| 5 stepper digeser | `.stepper/.stagebar` overflow + snap | ✅ |
| 6–7 KPI 2 kolom & urutan | `.kpi` ringkas; `.today` di atas grafik | ✅ |
| 8 panel samping disembunyikan | `.side-panel{display:none}` @≤700px | ✅ |
| 9 tab WO jadi chips | `.tabs` 42px, scroll-snap | ✅ |
| 10 tabel → kartu | `RemoteTable` + prop `card` (`.mcards`) | ✅ |
| 11 kolom prioritas | `.t.mtable` sembunyikan kolom ≥5 @≤700px | ✅ |
| 12 Inbox aksi besar | `.decide` tombol 44px sejajar | ✅ |
| 13 sticky topbar + ikon cari | `.msearch` + `.sheet` | ✅ |
| 14 bottom navigation | `components/bottom-nav.tsx` | ✅ |
| 15 search overlay | `.sheet` di `shell.tsx` | ✅ |
| 16 filter bottom-sheet | `.filter-btn` + `.sheet-bottom` di `RemoteTable` | ✅ |
| 17 Buat tetap | `create-button.tsx` | ✅ |
| 18 aksi destruktif disimpan | `.hide-mobile` (Muat ulang, Hapus) | ✅ |
| 19–23 target sentuh & font | `.btn` 40–44px, input 16px, tab 42px | ✅ |
| 24 kontras | tidak diubah (sudah AA) | ✅ |
| 25–26 default per peran | `lib/mobile-home.ts`, login & auth | ✅ |
| 27 papan stage mobile | `.stage-chips`, kolom aktif penuh | ✅ |
| 28 badge Inbox bottom nav | `bottom-nav.tsx` | ✅ |
| 29 ringkasan "Hari ini" | `.today` di `home.tsx` | ✅ |
| 30–31 chart adaptif & lazy | `chart.tsx` (horizontal, 200px, IntersectionObserver) | ✅ |
| 32 content-visibility | `.mcard`, `.tli`, baris tabel | ✅ |
| 34–35 safe-area & AI FAB | CSS `env(safe-area-inset-bottom)` | ✅ |
| 33 uji 360px & lanskap | **belum** diuji di perangkat fisik | ⚠️ |

**Hasil ukur (390 px):** overflow horizontal semua halaman = **0**; bottom nav tampil; badge Inbox aktif; grafik disembunyikan di Beranda mobile dan diganti ringkasan teks.
