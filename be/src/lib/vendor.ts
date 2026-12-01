import { prisma } from '@/lib/db'
import { tolerateMissing } from '@/lib/safe'

/**
 * Item 16 — WorkOrder → Vendor.
 * Sumber kebenaran baru: `vendorId` (opsional). Kolom ini dibuat lewat SQL manual dan
 * TIDAK di-include di query Prisma mana pun supaya API lama tetap jalan walau SQL belum
 * dijalankan. Selama itu, mapping dilakukan saat serialisasi dari `vendorCode` (string bebas)
 * ke `Vendor.code` — tanpa migrasi data.
 */
export type VendorRef = { id: string; code: string; name: string; matchedBy: 'code' | 'unmapped' }

export async function vendorMapByCode(): Promise<Map<string, { id: string; code: string; name: string }>> {
  const vendors = await tolerateMissing(() => prisma.vendor.findMany({ select: { id: true, code: true, name: true } }), [])
  return new Map(vendors.map((v) => [v.code.trim().toLowerCase(), v]))
}

export function resolveVendor(
  rows: { vendorCode: string | null },
  byCode: Map<string, { id: string; code: string; name: string }>,
): VendorRef | null {
  if (!rows.vendorCode?.trim()) return null
  const hit = byCode.get(rows.vendorCode.trim().toLowerCase())
  if (hit) return { ...hit, matchedBy: 'code' }
  return { id: '', code: rows.vendorCode.trim(), name: rows.vendorCode.trim(), matchedBy: 'unmapped' }
}
