-- 006_customer_contact.sql — item 18
-- Field kontak opsional pada master Customer. Seed tetap berjalan tanpa field ini (nullable).
-- Perintah aman dijalankan sekali; jika kolom sudah ada dapat diabaikan.

ALTER TABLE "Customer" ADD COLUMN "npwp" TEXT;

ALTER TABLE "Customer" ADD COLUMN "picName" TEXT;

ALTER TABLE "Customer" ADD COLUMN "picPhone" TEXT;
