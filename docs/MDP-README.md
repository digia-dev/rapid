# MDP — Management Data Project · Rapid Network

Aplikasi manajemen data project untuk **PT Media Cepat Indonesia (Rapid Network)**.
Alur & desain mengikuti `docs/index.html`; data diisi dari `seed/`; info layanan dari `docs/COMPRO RAPID NETWORK 2026.pdf`.

| Folder | Isi | Port |
| --- | --- | --- |
| `fe/` | Frontend Next.js 15 + React 19 | 3000 |
| `be/` | Backend/API Next.js Route Handlers + Prisma (SQLite) | 4000 |

## Menjalankan
```powershell
cd be; npm install; npm run setup; npm run dev      # http://localhost:4000
cd fe; npm install; npm run dev                     # http://localhost:3000
```
Akun demo (password `rapid123`): `admin@`, `director@`, `manager@`, `staff@rapid.net.id`.

## Entitas (kesepakatan terbaru)
| Poin | Ketentuan |
| --- | --- |
| Entitas pusat | **Project** (per pelanggan + site), detail 11 tab seperti index.html |
| Status | **dari MDP**: work order DONE / PROGRESS (status project mengikuti index.html: draft → … → completed) |
| Stage | **dari index.html**: 13 stage (Request Received → … → BAST → Completed) |
| Layanan | **dari MDP**: katalog + 589 SID (RIXID, RIXGG, IPTX, COLO, DF, XC, LLDC, LLIC, VAS, dst.) |
| Task | milik Work Order, wajib punya **divisi** (TEK/KOM/INF/OPS); tampil & dikelola per project |
| Prioritas | **dari index.html**: Critical/High/Medium/Low; default turunan WO aktif, bisa diubah manual |
| Pelanggan | **dari MDP**: 112 pelanggan dari sheet CLIENT + WORK ORDER |

## Detail Task (modal hampir penuh layar)
- Buka dari tab **Tasks / Board / Timeline** project → modal ±94 vh, lebar 1180px (bukan slider kanan).
- Isi: Detail (status, PIC, divisi, prioritas, tenggat), **Checklist**, **Evidence/bukti kerja**, **Lampiran**, **Subtask**, **Komentar** (mention `@nama`), **Riwayat**, deskripsi & metadata.
- API: `GET/PATCH /api/tasks/{id}/detail`, `POST /api/tasks/{id}/comments`.

## Ketentuan perbaikan P0 (sudah dikerjakan)
1. **Stage + Overview selalu tampil**: bar stage (mis. `Stage Execution · langkah 10/13`) + status + prioritas + progress di atas tab; Overview selalu tab pertama.
2. **Detail project 11 tab**: Overview (stepper 13 stage, prioritas), Tasks, Board (drag per divisi), Timeline (Gantt), Calendar, Documents, Survey, Work Order, Assets, Approvals, Activity.
2. **Slide/drawer detail Task** (dibuka dari Tasks/Board/Timeline) — pola drawer di index.html.
3. **Kalender & timeline project** aktif dengan data nyata (task tenggat, survey, target selesai).
4. **Prioritas & stage bisa diubah** dari header project.
5. **Pindah stage** dengan alasan saat menutup project (Completed).
6. **Endpoint** `GET /api/projects/bundled?id=` (satu request untuk semua tab), `PATCH /api/projects/{id}`, `/api/tickets`, `/api/events`.

Tahap berikut (belum): Events/Schedule mandiri, Ticket/issue module penuh, drag & drop board project, bulk action + export CSV semua tabel, row menu (edit/dup/hapus), settings yang benar-benar menyimpan, permission editable, Google Sheets sync.

## Verifikasi
- `be`: `npx tsc --noEmit` bersih, seed 112 project / 305 WO / 72 task berhasil.
- `fe`: `npx tsc --noEmit` bersih; 11 tab detail project terverifikasi di browser (Playwright), drawer task berfungsi.
