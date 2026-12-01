import { prisma } from './db'

/**
 * Tabel/kolom baru (SQL manual di `prisma/manual/*.sql`) mungkin belum diterapkan pada DB dev.
 * Helper di sini membuat fitur baru degradasi dengan rapi (kosong/no-op) alih-alih 500,
 * tanpa menyembunyikan error logika lain: hanya error "kolom/tabel tidak ada" yang ditelan.
 */

function isMissingSchemaError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code
  if (code === 'P2021' || code === 'P2022') return true
  const message = error instanceof Error ? error.message : String(error)
  if (/no such table|no such column|does not exist in the current database/i.test(message)) return true
  // Bila error Prisma dibungkus lapisan lain (getter `code` hilang), telusuri rantai cause.
  const cause = (error as { cause?: unknown } | null)?.cause
  if (cause && cause !== error) return isMissingSchemaError(cause)
  return false
}

/** Jalankan query; bila tabel/kolom belum dimigrasi kembalikan `fallback` (nilai atau thunk). */
export async function tolerateMissing<T>(run: () => Promise<T>, fallback: T | (() => T | Promise<T>)): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (isMissingSchemaError(error)) {
      console.warn('[schema] tabel/kolom belum dimigrasi:', String((error as Error)?.message || error).split('\n').slice(-1)[0])
      return typeof fallback === 'function' ? await (fallback as () => T | Promise<T>)() : fallback
    }
    throw error
  }
}

/** Versi void untuk jalur tulis (log, notifikasi) yang tidak boleh menggagalkan request utama. */
export async function tolerateMissingWrite(run: () => Promise<unknown>): Promise<void> {
  await tolerateMissing(async () => {
    await run()
    return true
  }, false)
}

/** Id ringkas ber-prefix. Pola sama dengan route lain (`Date.now` + suffix acak). */
export function shortId(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/**
 * Akses model baru (Notification / SyncLog / AiLog).
 * Model ini sudah ada di `prisma/schema.prisma` dan di DB dev (lihat `prisma/manual/*.sql`).
 * Bila DB belum dimigrasi, pemanggil tetap aman lewat `tolerateMissing`/`tolerateMissingWrite`.
 */

export type NewModel = 'notification' | 'syncLog' | 'aiLog'

export type AnyDelegate = {
  create: (args: unknown) => Promise<unknown>
  count: (args?: unknown) => Promise<number>
  findMany: (args?: unknown) => Promise<unknown[]>
  updateMany: (args: unknown) => Promise<{ count: number }>
  update: (args: unknown) => Promise<unknown>
  upsert: (args: unknown) => Promise<unknown>
}

/** Delegasi Prisma untuk model baru; `undefined` bila client/DB belum siap. */
export function newModelDelegate(name: NewModel): AnyDelegate | undefined {
  return (prisma as unknown as Record<string, AnyDelegate | undefined>)[name]
}

/** Kompatibilitas: jalankan kerja pada delegasi model baru (Notification/SyncLog/AiLog). */
export async function withNewModel<T, D = AnyDelegate>(name: NewModel, run: (delegate: D) => Promise<T>): Promise<T> {
  const delegate = newModelDelegate(name)
  if (!delegate) throw new Error(`model ${name} belum tersedia pada Prisma client`)
  return run(delegate as unknown as D)
}