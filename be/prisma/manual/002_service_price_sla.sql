-- 002_service_price_sla.sql — item 17
-- Kolom opsional harga (rupiah, integer) dan SLA pada master layanan.
-- TIDAK dijalankan otomatis. SQLite menolak "ADD COLUMN IF NOT EXISTS"; perintah di bawah
-- aman dijalankan sekali. Jika kolom sudah ada, perintah gagal dengan "duplicate column name"
-- — abaikan saja.

ALTER TABLE "Service" ADD COLUMN "price" INTEGER;

ALTER TABLE "Service" ADD COLUMN "sla" TEXT;
