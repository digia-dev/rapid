-- 001_notification.sql — item 15
-- Tabel kotak masuk notifikasi. TIDAK dijalankan otomatis (jangan pakai `prisma migrate`).
-- Jalankan manual saat DB dev/prod siap: sqlite3 prisma/dev.db < prisma/manual/001_notification.sql
-- Semua pernyataan idempoten / aman diulang.

CREATE TABLE IF NOT EXISTS "Notification" (
  "id"        TEXT    NOT NULL PRIMARY KEY,
  "userId"    TEXT,
  "kind"      TEXT    NOT NULL,
  "title"     TEXT    NOT NULL,
  "body"      TEXT,
  "refType"   TEXT,
  "refId"     TEXT,
  "read"      BOOLEAN NOT NULL DEFAULT false,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "Notification_userId_read_idx" ON "Notification" ("userId", "read");

-- Catatan: SQLite tidak mendukung "ADD CONSTRAINT … FOREIGN KEY" lewat ALTER TABLE.
-- Pada prisma/schema.prisma relasi user tercatat sebagai relasi opsional; foreign key di atas
-- hanya terpasang saat tabel dibuat dengan script ini. Jika instalasi lama tidak bisa memakai FK,
-- kolom userId tetap valid tanpa constraint (Prisma tidak memaksa FK saat runtime SQLite).
