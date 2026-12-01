-- README — migrasi manual

`prisma db push` / `prisma migrate dev` **tidak dipakai** di proyek ini karena dapat menimpa
data seed. Perubahan skema yang sudah ada di `prisma/schema.prisma` diterapkan manual lewat
file SQL di folder ini pada DB yang siap (`prisma/dev.db`).

| File | Item | Perubahan |
|------|------|-----------|
| `001_notification.sql` | 15 | tabel `Notification` (+ index) |
| `002_service_price_sla.sql` | 17 | kolom `Service.price`, `Service.sla` |
| `003_ailog.sql` | 26–28 | tabel `AiLog` (+ index) |
| `004_synclog.sql` | 21–25 | tabel `SyncLog` (+ index) |
| `005_workorder_vendor.sql` | 16 | kolom `WorkOrder.vendorId` (tanpa FK; SQLite) |
| `006_customer_contact.sql` | 18 | kolom `Customer.npwp`, `picName`, `picPhone` |

Cara pakai (contoh, jalankan saat DB tidak sedang dipakai dev server):

```powershell
sqlite3 prisma/dev.db ".read prisma/manual/001_notification.sql"
```

Semua kode backend dibuat **toleran** bila SQL belum dijalankan: query ke tabel/kolom yang
belum ada dibungkus `try/catch` dan mengembalikan hasil kosong (lihat `be/src/lib/safe.ts`).
Jalankan `npx prisma generate` setelah mengubah `schema.prisma`.
