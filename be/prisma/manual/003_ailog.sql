-- 003_ailog.sql — item 26–28
-- Jejak pertanyaan Asisten AI + intent/tool calls + id data yang berubah.

CREATE TABLE IF NOT EXISTS "AiLog" (
  "id"         TEXT    NOT NULL PRIMARY KEY,
  "userId"     TEXT    NOT NULL,
  "question"   TEXT    NOT NULL,
  "intent"     TEXT,
  "toolsJson"  TEXT,
  "changedIds" TEXT,
  "createdAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AiLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "AiLog_userId_createdAt_idx" ON "AiLog" ("userId", "createdAt");
