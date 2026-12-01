# Tugas A — Backend item 15–30 (catatan teknis)

Ringkasan perubahan backend untuk item 15–30. Frontend (`/fe`) tidak diubah.

## Migrasi DB (wajib sebelum fitur baru aktif)

`prisma/schema.prisma` sudah diperbarui. Per kolom/tabel baru: **semuanya sudah ada di DB dev**
(diverifikasi langsung: Notification, SyncLog, AiLog, `Service.price`, `Customer.npwp`,
`WorkOrder.vendorId`). File SQL manual di `prisma/manual/` tetap disediakan sebagai catatan
migrasi untuk lingkungan lain (dev/staging/prod baru) dan tidak perlu dijalankan ulang di DB ini.
Sesuai aturan spec, tidak ada `db push`/`migrate` yang dijalankan (lihat `prisma/manual/README.md`):

| File | Item |
|---|---|
| `prisma/manual/001_notification.sql` | Notification |
| `prisma/manual/002_service_price_sla.sql` | Service.price/sla |
| `prisma/manual/003_ailog.sql` | AiLog |
| `prisma/manual/004_synclog.sql` | SyncLog |
| `prisma/manual/005_workorder_vendor.sql` | WorkOrder.vendorId |
| `prisma/manual/006_customer_contact.sql` | Customer.npwp/picName/picPhone |

- endpoint baca dan log tulis toleran terhadap kolom/tabel yang belum ada (`tolerateMissing` /
  `tolerateMissingWrite` di `src/lib/safe.ts`): hasil kosong atau no-op alih-alih 500,
- item 16 tetap berfungsi tanpa kolom `vendorId` karena relasi diserialisasi dari `vendorCode`.

## Prasyarat runtime

- Setelah `prisma generate`, **restart dev server BE** agar client Prisma memuat model baru.
  Tanpa restart, `withNewModel()` di `src/lib/safe.ts` memuat generated client langsung dari disk
  (hydrator) agar fitur baru tetap berjalan.

## Peta endpoint baru

| Endpoint | Item | Guard |
|---|---|---|
| `GET/PATCH /api/notifications` | 15 | login |
| `GET /api/services`, `PATCH /api/services` | 17 | login / `Settings.update` |
| `GET/PATCH /api/branches` | 19 | login / `Settings.update` |
| `GET /api/integrations/sheets` (+`PATCH`) | 21–25 | `Settings.read` / `Settings.update` |
| `GET /api/integrations/sheets/export?entity=` | 21–23 | `Reports.export` |
| `POST /api/integrations/sheets/import` | 22–24 | login |
| `GET /api/integrations/sheets/log` | 25 | `Settings.read` |
| `POST /api/ai/apply` | 26–27 | `Task.create` / `Work Order.create` |
| `GET /api/reports/export?type=&format=csv\|json` | 30 | `Reports.export` |
| `GET /api/reports?type=` | 29 | login (type tak dikenal → 400) |

## Bentuk respons kunci

- Import sheet: `{ entity, applied, skipped, conflicts: [{ id, reason, field?, sheetValue?, dbValue? }], changedIds }`
  dengan `reason` ∈ `stale` | `missing-syncedAt` | `unknown-id`. Konflik **tidak** menimpa data.
- `POST /api/ai`: bentuk lama (`answer`, `refs`, `suggestions`, `actions`, `question`) tetap,
  ditambah `intent` dan `draft` (draf tulis, belum disimpan) untuk intent "buat task"/"draft wo".
- Ekspor laporan: `text/csv` (UTF-8 BOM) atau `application/json`; format lain → 400.
