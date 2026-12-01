-- 005_workorder_vendor.sql — item 16
-- Kolom vendorId opsional pada WorkOrder (relasi ke Vendor).
-- SQLite tidak bisa menambah FOREIGN KEY lewat ALTER TABLE, jadi kolom ditambahkan tanpa FK.
-- Prisma hanya memakai kolom ini saat relasi `vendor` di-include; nilai lama dibiarkan NULL.
-- Pemetaan legacy: bila kolom kosong, server mencocokkan `vendorCode` ke `Vendor.code`
-- di serializer (lihat be/src/lib/vendor.ts) — tanpa migrasi data.

ALTER TABLE "WorkOrder" ADD COLUMN "vendorId" TEXT;
