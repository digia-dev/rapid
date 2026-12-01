-- 004_synclog.sql — item 21–25 (Spreadsheet / AppScript sync)
-- Log ringan setiap export/import sheet.

CREATE TABLE IF NOT EXISTS "SyncLog" (
  "id"        TEXT    NOT NULL PRIMARY KEY,
  "entity"    TEXT    NOT NULL,
  "direction" TEXT    NOT NULL,
  "status"    TEXT    NOT NULL,
  "applied"   INTEGER NOT NULL DEFAULT 0,
  "skipped"   INTEGER NOT NULL DEFAULT 0,
  "conflicts" INTEGER NOT NULL DEFAULT 0,
  "message"   TEXT,
  "userId"    TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "SyncLog_entity_createdAt_idx" ON "SyncLog" ("entity", "createdAt");
