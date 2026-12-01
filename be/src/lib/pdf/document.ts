import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'

/**
 * Penyusun PDF dokumen Rapid Network, mengikuti templat di docs/:
 * - FAB  : Formulir Aktivasi Berlangganan (band biru, kotak field, tabel biaya)
 * - BAST : Berita Acara Serah Terima + Lampiran I data teknis
 * - MSA  : Formulir Registrasi & Perjanjian Layanan Induk
 * - QUO/PO/RPT: dokumen umum dengan kop yang sama
 */

export type PdfDocInput = {
  type: string
  number: string
  date: string | null
  status: string
  version: number
  note: string | null
  creator: string | null
  text: string
  customer: {
    name: string
    customerId: string
    site: string | null
    industry: string | null
    picName: string | null
    picPhone: string | null
    npwp: string | null
  }
  project: { code: string; name: string; site: string }
  workOrder: {
    number: string
    category: string
    serviceName: string
    serviceType: string | null
    capacity: string | null
    installationAddress: string | null
    picName: string | null
    phone: string | null
    activeDate: string | null
  } | null
  service: { sid: string; cid: string; serviceName: string; capacity: string | null; vlan: string | null; router: string | null; asn: string | null } | null
  msa: { number: string; date: string | null; billing: { install: string | null; recurring: string | null } | null } | null
  company: Record<string, string>
  signer: { name: string; role: string }
}

const A4 = { w: 595.28, h: 841.89 }
const M = 42
const W = A4.w - M * 2
const NAVY = rgb(0.08, 0.16, 0.32)
const ACCENT = rgb(0.06, 0.4, 0.9)
const INK = rgb(0.1, 0.13, 0.18)
const GREY = rgb(0.4, 0.45, 0.53)
const BORDER = rgb(0.55, 0.62, 0.72)
const SOFT = rgb(0.95, 0.96, 0.98)
const WHITE = rgb(1, 1, 1)

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

export function longDate(value: string | null | undefined): string {
  const d = value ? new Date(value) : new Date()
  if (Number.isNaN(d.getTime())) return String(value || '')
  const today = new Date()
  const effective = d.getTime() > today.getTime() ? today : d
  return `${effective.getDate()} ${MONTHS[effective.getMonth()]} ${effective.getFullYear()}`
}

function weekday(value: string | null | undefined): string {
  const d = value ? new Date(value) : new Date()
  const effective = d.getTime() > Date.now() ? new Date() : d
  return Number.isNaN(effective.getTime()) ? '' : DAYS[effective.getDay()]
}

/** Karakter di luar WinAnsi dibuang agar penulisan PDF tidak gagal. */
function clean(text: string | null | undefined): string {
  return (text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00a0/g, ' ')
    .replace(/[^\x09\x0A\x20-\xFF]/g, '')
}

function rupiah(value: number): string {
  return `Rp${value.toLocaleString('id-ID')}`
}

function digits(text: string | null | undefined): number {
  return Number((text || '').replace(/[^\d]/g, '')) || 0
}

class Doc {
  page!: PDFPage
  y = 0
  constructor(
    readonly pdf: PDFDocument,
    readonly regular: PDFFont,
    readonly bold: PDFFont,
    readonly logo: PDFImage | null,
    readonly company: Record<string, string>,
  ) {}

  /** Halaman baru lengkap dengan band header dan footer. Title dipakai saat halaman pertama. */
  newPage(title = '', subtitle = '') {
    this.page = this.pdf.addPage([A4.w, A4.h])
    this.drawBand(title, subtitle)
    this.y = A4.h - 108
    return this.page
  }

  drawBand(title: string, subtitle: string) {
    const bandH = 78
    this.page.drawRectangle({ x: 0, y: A4.h - bandH, width: A4.w, height: bandH, color: NAVY })
    this.page.drawRectangle({ x: 0, y: A4.h - bandH - 4, width: A4.w, height: 4, color: ACCENT })

    if (this.logo) {
      const lw = 84
      const lh = Math.min(40, (this.logo.height / this.logo.width) * lw)
      // panel putih agar logo biru tetap terbaca di atas band
      this.page.drawRectangle({ x: M - 6, y: A4.h - bandH / 2 - lh / 2 - 6, width: lw + 12, height: lh + 12, color: WHITE })
      this.page.drawImage(this.logo, { x: M, y: A4.h - bandH / 2 - lh / 2, width: lw, height: lh })
    }

    const right = A4.w - M
    const put = (text: string, yPos: number, size: number, font: PDFFont, color = WHITE) => {
      const value = clean(text)
      this.page.drawText(value, { x: right - font.widthOfTextAtSize(value, size), y: yPos, size, font, color })
    }
    put(`${this.company.org} - ${this.company.orgShort}`, A4.h - 26, 8.5, this.bold)
    put(this.company.headOffice || '', A4.h - 38, 7.4, this.regular, rgb(0.85, 0.89, 0.96))
    put(`email: ${this.company.email || ''} | Phone: ${this.company.phone || ''}`, A4.h - 50, 7.4, this.regular, rgb(0.85, 0.89, 0.96))
    put(this.company.website || '', A4.h - 62, 7.4, this.regular, rgb(0.7, 0.78, 0.9))

    if (title) {
      // Area judul di bawah band: garis aksen, judul tebal, subjudul abu.
      this.y = A4.h - bandH - 26
      this.page.drawRectangle({ x: M, y: this.y + 3, width: 3, height: 14, color: ACCENT })
      this.page.drawText(clean(title), { x: M + 10, y: this.y, size: 13.5, font: this.bold, color: NAVY })
      if (subtitle) {
        this.page.drawText(clean(subtitle), { x: M + 10, y: this.y - 14, size: 8.4, font: this.regular, color: GREY })
        this.y -= 44
      } else this.y -= 34
    }
  }

  drawFooter() {
    const pages = this.pdf.getPages()
    pages.forEach((page, index) => {
      page.drawRectangle({ x: 0, y: 0, width: A4.w, height: 34, color: NAVY })
      page.drawText(clean(`${this.company.org} (${this.company.orgShort}) - ${this.company.headOffice || ''}`), { x: M, y: 13, size: 7, font: this.regular, color: rgb(0.8, 0.85, 0.93) })
      const label = `${index + 1}`
      page.drawCircle({ x: A4.w - M - 6, y: 17, size: 8, color: ACCENT })
      page.drawText(label, { x: A4.w - M - 6 - this.bold.widthOfTextAtSize(label, 7) / 2, y: 14.5, size: 7, font: this.bold, color: WHITE })
    })
  }

  ensure(height: number) {
    if (this.y - height < 62) this.newPage()
  }

  wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const out: string[] = []
    for (const raw of clean(text).split('\n')) {
      const words = raw.split(/\s+/).filter(Boolean)
      if (!words.length) {
        out.push('')
        continue
      }
      let line = ''
      for (const word of words) {
        const next = line ? `${line} ${word}` : word
        if (font.widthOfTextAtSize(next, size) > width && line) {
          out.push(line)
          line = word
        } else line = next
      }
      if (line) out.push(line)
    }
    return out
  }

  text(value: string, { x = M, size = 9.5, bold = false, color = INK, width = W, lh, align = 'left' }: { x?: number; size?: number; bold?: boolean; color?: typeof INK; width?: number; lh?: number; align?: 'left' | 'right' | 'center' } = {}) {
    const font = bold ? this.bold : this.regular
    const lineHeight = lh ?? size * 1.4
    for (const line of this.wrap(value, font, size, width)) {
      this.ensure(lineHeight)
      const tw = font.widthOfTextAtSize(line, size)
      const px = align === 'right' ? x + width - tw : align === 'center' ? x + (width - tw) / 2 : x
      this.page.drawText(line, { x: px, y: this.y - size, size, font, color })
      this.y -= lineHeight
    }
  }

  space(height: number) {
    this.y -= height
  }

  /** Judul bagian berbentuk pil biru seperti templat. */
  section(title: string) {
    this.ensure(26)
    this.space(10)
    const h = 16
    this.page.drawRectangle({ x: M, y: this.y - h + 4, width: W, height: h, color: ACCENT })
    this.page.drawText(clean(title).toUpperCase(), { x: M + 8, y: this.y - h + 9, size: 8.6, font: this.bold, color: WHITE })
    this.y -= h + 8
  }

  /** Baris formulir berbingkai: label kiri, nilai kanan (mengikuti kotak pada templat). */
  row(label: string, value: string, labelW = 150, height?: number) {
    const size = 9
    const lines = this.wrap(value || '-', this.bold, size, W - labelW - 18)
    const h = height ?? Math.max(20, lines.length * 12 + 10)
    this.ensure(h)
    const top = this.y
    this.page.drawRectangle({ x: M, y: top - h, width: W, height: h, borderColor: BORDER, borderWidth: 0.7 })
    this.page.drawLine({ start: { x: M + labelW, y: top }, end: { x: M + labelW, y: top - h }, thickness: 0.7, color: BORDER })
    this.page.drawRectangle({ x: M, y: top - h, width: labelW, height: h, color: SOFT })
    lines.forEach((line, i) => {
      this.page.drawText(line, { x: M + labelW + 8, y: top - 13 - i * 12, size, font: this.bold, color: INK })
    })
    this.wrap(label, this.regular, 8.2, labelW - 12).forEach((line, i) => {
      this.page.drawText(line, { x: M + 6, y: top - 12 - i * 10, size: 8.2, font: this.regular, color: GREY })
    })
    this.y = top - h
  }

  /** Kotak centang berbingkai. */
  checkbox(x: number, y: number, on: boolean, boxSize = 9) {
    this.page.drawRectangle({ x, y, width: boxSize, height: boxSize, borderColor: BORDER, borderWidth: 0.8, color: WHITE })
    if (on) {
      this.page.drawLine({ start: { x: x + 1.6, y: y + 4.8 }, end: { x: x + 3.6, y: y + 2.4 }, thickness: 1.3, color: ACCENT })
      this.page.drawLine({ start: { x: x + 3.6, y: y + 2.4 }, end: { x: x + 7.6, y: y + 7.6 }, thickness: 1.3, color: ACCENT })
    }
  }

  /** Satu baris pilihan: label + beberapa kotak centang. */
  choices(label: string, options: string[], selected: string, labelW = 150) {
    const size = 8.4
    const width = W - labelW - 12
    const rows: { option: string; x: number }[][] = []
    let current: { option: string; x: number }[] = []
    let x = 0
    for (const option of options) {
      const w = this.regular.widthOfTextAtSize(clean(option), size) + 20
      if (x + w > width && current.length) {
        rows.push(current)
        current = []
        x = 0
      }
      current.push({ option, x })
      x += w
    }
    if (current.length) rows.push(current)
    const h = Math.max(24, rows.length * 15 + 10)
    this.ensure(h)
    const top = this.y
    this.page.drawRectangle({ x: M, y: top - h, width: W, height: h, borderColor: BORDER, borderWidth: 0.7 })
    this.page.drawLine({ start: { x: M + labelW, y: top }, end: { x: M + labelW, y: top - h }, thickness: 0.7, color: BORDER })
    this.page.drawRectangle({ x: M, y: top - h, width: labelW, height: h, color: SOFT })
    this.wrap(label, this.regular, 8.2, labelW - 12).forEach((line, i) => {
      this.page.drawText(line, { x: M + 6, y: top - 12 - i * 10, size: 8.2, font: this.regular, color: GREY })
    })
    rows.forEach((row, r) => {
      const yBase = top - 16 - r * 15
      row.forEach(({ option, x: offset }) => {
        const on = option.toLowerCase() === selected.toLowerCase()
        const px = M + labelW + 8 + offset
        this.checkbox(px, yBase, on)
        this.page.drawText(clean(option), { x: px + 13, y: yBase + 1, size, font: on ? this.bold : this.regular, color: INK })
      })
    })
    this.y = top - h
  }

  table(headers: { label: string; width: number; align?: 'left' | 'right' }[], rows: string[][], totalRows: number[] = []) {
    const size = 8.4
    const drawHead = () => {
      this.ensure(18)
      const top = this.y
      this.page.drawRectangle({ x: M, y: top - 16, width: W, height: 16, color: SOFT })
      this.page.drawLine({ start: { x: M, y: top }, end: { x: M + W, y: top }, thickness: 0.8, color: BORDER })
      this.page.drawLine({ start: { x: M, y: top - 16 }, end: { x: M + W, y: top - 16 }, thickness: 0.8, color: BORDER })
      let x = M + 6
      headers.forEach((h) => {
        const cw = W * h.width - 12
        const tw = this.bold.widthOfTextAtSize(clean(h.label), size)
        this.page.drawText(clean(h.label), { x: h.align === 'right' ? x + cw - tw : x, y: top - 11, size, font: this.bold, color: NAVY })
        x += W * h.width
      })
      this.y = top - 16
    }
    drawHead()
    rows.forEach((row, index) => {
      const cells = row.map((cell, i) => this.wrap(cell, this.regular, size, W * headers[i].width - 12))
      const h = Math.max(...cells.map((c) => c.length), 1) * 11 + 8
      if (this.y - h < 62) {
        this.newPage()
        drawHead()
      }
      const top = this.y
      if (totalRows.includes(index)) this.page.drawRectangle({ x: M, y: top - h, width: W, height: h, color: rgb(0.96, 0.98, 1) })
      let x = M + 6
      cells.forEach((lines, i) => {
        const cw = W * headers[i].width - 12
        lines.forEach((line, k) => {
          const tw = (i === 0 ? this.bold : this.regular).widthOfTextAtSize(line, size)
          const font = i === 0 ? this.bold : this.regular
          this.page.drawText(line, { x: headers[i].align === 'right' ? x + cw - tw : x, y: top - 12 - k * 11, size, font })
        })
        x += W * headers[i].width
      })
      this.y = top - h
      this.page.drawLine({ start: { x: M, y: this.y }, end: { x: M + W, y: this.y }, thickness: 0.6, color: BORDER })
    })
    this.space(10)
  }

  /** Tanda tangan dua kolom dengan ruang kosong untuk cap. */
  signatures(left: { org: string; role: string; name: string }, right: { org: string; role: string; name: string }, place: string, date: string) {
    this.ensure(132)
    this.space(14)
    const colW = W / 2 - 10
    const top = this.y
    const draw = (x: number, block: { org: string; role: string; name: string }) => {
      this.page.drawText(clean(`${place}, ${date}`), { x, y: top, size: 8.6, font: this.regular, color: GREY })
      this.page.drawText(clean(block.org), { x, y: top - 15, size: 9, font: this.bold, color: NAVY })
      this.page.drawText(clean(block.role), { x, y: top - 27, size: 8.4, font: this.regular, color: GREY })
      this.page.drawLine({ start: { x, y: top - 72 }, end: { x: x + colW * 0.82, y: top - 72 }, thickness: 0.8, color: BORDER })
      this.page.drawText(clean(block.name.toUpperCase()), { x, y: top - 85, size: 9, font: this.bold })
    }
    draw(M, left)
    draw(M + W / 2 + 10, right)
    this.y = top - 100
  }
}

async function loadLogo(pdf: PDFDocument): Promise<PDFImage | null> {
  const candidates = [
    path.join(process.cwd(), 'public', 'brand', 'rapid-logo-blue.png'),
    path.join(process.cwd(), '..', 'fe', 'public', 'brand', 'rapid-logo-blue.png'),
  ]
  for (const file of candidates) {
    try {
      return await pdf.embedPng(await readFile(file))
    } catch {
      continue
    }
  }
  return null
}

/** Jenis pilihan layanan mengikuti templat FAB. */
function connectivityOption(input: PdfDocInput): string {
  const label = `${input.workOrder?.serviceName || ''} ${input.workOrder?.serviceType || ''} ${input.project.name || ''}`.toLowerCase()
  if (label.includes('ggc')) return 'RapidIX + GGC'
  if (label.includes('rapidix plus')) return 'RapidIX Plus'
  if (label.includes('rapidix')) return 'RapidIX'
  if (label.includes('local loop') || label.includes('metro')) return 'Metro Local Loop'
  if (label.includes('colo')) return 'Colocation'
  if (label.includes('internet')) return 'Dedicated Internet'
  return 'Lainnya'
}

function activityOption(category: string): string {
  const map: Record<string, string> = { NEW: 'Aktivasi Baru', UPGRADE: 'Upgrade', DOWNGRADE: 'Downgrade', RELOKASI: 'Relocation', TRIAL: 'Trial', DISMANTLE: 'Lainnya', ISOLIR: 'Lainnya' }
  return map[category] || 'Aktivasi Baru'
}

function siteAddress(input: PdfDocInput): string {
  return input.workOrder?.installationAddress || input.project.site || input.customer.site || '-'
}

function partyName(input: PdfDocInput): string {
  return (input.customer.picName || '').replace(/[^\p{L}\s.'-]/gu, '').trim() || input.customer.name
}

/* --------------------------------- FAB --------------------------------- */

function buildFab(doc: Doc, input: PdfDocInput) {
  const wo = input.workOrder
  const c = input.customer
  doc.newPage('Formulir Aktivasi Berlangganan (FAB)', `Subscription Activation Form - ${input.number}`)
  doc.text(
    'Formulir Aktivasi Berlangganan (FAB) wajib diisi setiap kali Pelanggan melakukan pemesanan layanan baru atau melakukan perubahan terhadap layanan yang sudah berjalan. / Subscription Activation Form (SAF) must be completed whenever the Customer places a new service order or requests changes to an existing service.',
    { size: 8.2, color: GREY },
  )

  doc.section('Informasi Pelanggan / Customer Information')
  doc.row('Nama perusahaan atau instansi / Company', c.name)
  doc.row('Alamat / Address', siteAddress(input))
  doc.row('No. Perjanjian Layanan Induk (MSA) ID', input.msa?.number || '-')
  doc.row('Tanggal Kontrak PLI / MSA Date', input.msa?.date ? longDate(input.msa.date) : '-')
  doc.row('Nomor Pelanggan / Customer ID', c.customerId)
  doc.row('No. Purchase Order / PO ID', '-')
  doc.row('Tanggal Pengisian / Entry Date', longDate(input.date))

  doc.section('Informasi Layanan / Service Information')
  doc.choices('Jenis Aktivitas / Type of Activity', ['Aktivasi Baru', 'Upgrade', 'Downgrade', 'Relocation', 'Trial', 'Lainnya'], activityOption(wo?.category || 'NEW'))
  doc.choices('Pilihan Layanan / Service Option', ['Dedicated Internet', 'Metro Local Loop', 'RapidIX', 'RapidIX + GGC', 'RapidIX Plus', 'Colocation'], connectivityOption(input))
  doc.row('Layanan / Service', wo?.serviceName || input.project.name)
  doc.row('Kapasitas / Capacity', wo?.capacity || input.service?.capacity || '-')
  doc.row('Jumlah / Quantity', '1')
  doc.row('Satuan / Measurement', ((wo?.capacity || input.service?.capacity || '').replace(/[0-9.\s]/g, '') || 'Unit'))
  doc.row('Layanan Tambahan / Additional Services', '-')
  doc.row('Tanggal Kesiapan Layanan / Ready for Service', wo?.activeDate ? longDate(wo.activeDate) : 'Segera / Immediately')

  doc.section('Informasi Teknis / Technical Information')
  doc.row('Alamat Asal (Point A) / Origin', doc.company.headOffice || '-')
  doc.row('Alamat Tujuan (Point Z) / Destination', siteAddress(input))
  doc.row('SID / CID', `${input.service?.sid || '-'} / ${input.service?.cid || c.customerId}`)
  doc.row('VLAN / Router', `${input.service?.vlan || '-'} / ${input.service?.router || '-'}`)
  doc.row('ASN', input.service?.asn || '-')
  doc.row('SLA', 'Sesuai Kontrak Induk (PLI) / Based on MSA')

  doc.section('Informasi Pembayaran / Payment Information')
  doc.row('Mata Uang / Currency', 'Indonesia Rupiah (IDR)')
  doc.row('Skema Pembayaran / Billing Type', 'Pascabayar / Postpaid')
  const recurring = digits(input.msa?.billing?.recurring)
  const install = digits(input.msa?.billing?.install)
  const subtotal = recurring + install
  const vat = Math.round(subtotal * 0.11)
  const headers = [
    { label: 'Description', width: 0.52 },
    { label: 'Qty', width: 0.12 },
    { label: 'Price', width: 0.18, align: 'right' as const },
    { label: 'Total', width: 0.18, align: 'right' as const },
  ]
  doc.text('Tagihan Sekali Bayar / One Time Charge', { size: 8.6, bold: true, color: NAVY })
  doc.space(4)
  doc.table(headers, [['Installation Fee', '1', rupiah(install), rupiah(install)]])
  doc.text('Tagihan Rutin / Recurring Charge', { size: 8.6, bold: true, color: NAVY })
  doc.space(4)
  doc.table(headers, [
    [wo?.serviceName || input.project.name, '1', rupiah(recurring), rupiah(recurring)],
    ['GRAND TOTAL', '', '', rupiah(subtotal)],
    ['PPn 11% / VAT 11%', '', '', rupiah(vat)],
    ['GRAND TOTAL + VAT 11%', '', '', rupiah(subtotal + vat)],
  ], [1, 3])
  doc.row('Nama Bank / Bank', 'BANK CENTRAL ASIA (BCA)')
  doc.row('Nama Rekening / Beneficiary', 'MEDIA CEPAT INDONESIA PT')
  doc.row('IDR (Rp) Account No.', '131-1220000')
  doc.row('SWIFT Code', 'CENAIDJA')

  doc.section('Pernyataan / Declaration')
  doc.text(
    'Dengan ini, PT Media Cepat Indonesia (Rapid Network) dan Pelanggan menyatakan bahwa seluruh informasi yang dicantumkan dalam Formulir Aktivasi Berlangganan (FAB) ini adalah akurat, lengkap, dan dapat dipertanggungjawabkan. Formulir FAB ini merupakan bagian yang tidak terpisahkan dari Perjanjian Layanan Induk (PLI) dan mengikat secara hukum bagi kedua belah pihak.',
    { size: 8.6 },
  )
  doc.signatures(
    { org: c.name, role: 'PELANGGAN / Customer', name: partyName(input) },
    { org: 'PT Media Cepat Indonesia (Rapid Network)', role: `PENYEDIA / Supplier - ${input.signer.role}`, name: input.signer.name },
    'Jakarta',
    longDate(input.date),
  )
}

/* --------------------------------- BAST -------------------------------- */

function buildBast(doc: Doc, input: PdfDocInput) {
  const c = input.customer
  const wo = input.workOrder
  const date = longDate(input.date)
  doc.newPage('Berita Acara Serah Terima (BAST)', `Nomor: ${input.number}`)

  doc.row('Nomor Dokumen', input.number)
  doc.row('Lampiran', '1 (Satu)')
  doc.row('Perihal', 'Berita Acara Aktivasi Layanan')
  doc.space(10)
  doc.text(`Berita Acara Serah Terima (BAST) Aktivasi Layanan ini dibuat dan ditandatangani pada hari ${weekday(input.date)}, ${date}, oleh pihak yang berwenang:`, { size: 9.4 })
  doc.space(4)

  doc.section('Pihak Pertama / First Party')
  doc.row('Nama', input.signer.name)
  doc.row('Perusahaan', 'PT Media Cepat Indonesia (Rapid Network)')
  doc.row('Jabatan', input.signer.role)

  doc.section('Pihak Kedua / Second Party')
  doc.row('Customer ID', c.customerId)
  doc.row('SID', input.service?.sid || '-')
  doc.row('Perusahaan / Instansi', c.name)
  doc.row('Alamat', siteAddress(input))
  doc.row('Penanggung Jawab', c.picName || '-')
  doc.row('Jabatan', c.industry || 'PIC Pelanggan')
  doc.row('No. Telp/HP', c.picPhone || wo?.phone || '-')

  doc.space(10)
  doc.text(
    `Dengan ini, PIHAK PERTAMA menyatakan bahwa proses ${activityOption(wo?.category || 'NEW').toLowerCase()} layanan ${wo?.serviceName || input.project.name} kepada PIHAK KEDUA telah selesai dilaksanakan. Adapun detail informasi mengenai teknis aktivasi dan perangkat yang digunakan dijelaskan dalam lampiran.`,
    { size: 9.4 },
  )
  doc.space(4)
  doc.text(
    'Berita Serah Terima ini merupakan dokumen pernyataan yang ditandatangani oleh PIHAK PERTAMA dan PIHAK KEDUA sebagai bukti bahwa layanan teraktivasi dengan baik sejak tanggal yang telah ditentukan di atas.',
    { size: 9.4 },
  )
  doc.space(4)
  doc.text('Demikian Berita Acara ini dibuat dan ditandatangani oleh kedua belah pihak untuk dipergunakan sebagaimana mestinya.', { size: 9.4 })
  doc.signatures(
    { org: c.name, role: c.industry || 'PIC Pelanggan', name: partyName(input) },
    { org: 'PT MEDIA CEPAT INDONESIA', role: input.signer.role, name: input.signer.name },
    'Jakarta',
    date,
  )

  doc.newPage('Lampiran I - BAST', 'Data Teknis Aktivasi Layanan')
  doc.row('Jenis Layanan', wo?.serviceName || input.project.name)
  doc.row('Lokasi Layanan', siteAddress(input))
  doc.row('Kapasitas / BW', wo?.capacity || input.service?.capacity || '-')
  doc.row('SID / CID', `${input.service?.sid || '-'} / ${input.service?.cid || c.customerId}`)
  doc.row('VLAN / Router', `${input.service?.vlan || '-'} / ${input.service?.router || '-'}`)
  doc.row('Nomor Work Order', wo?.number || '-')
  doc.row('Tanggal Aktivasi', wo?.activeDate ? longDate(wo.activeDate) : date)
  doc.row('Project', `${input.project.code} - ${input.project.name}`)
  doc.signatures(
    { org: c.name, role: c.industry || 'PIC Pelanggan', name: partyName(input) },
    { org: 'PT MEDIA CEPAT INDONESIA', role: input.signer.role, name: input.signer.name },
    'Jakarta',
    date,
  )
}

/* --------------------------------- MSA --------------------------------- */

function buildMsa(doc: Doc, input: PdfDocInput) {
  const c = input.customer
  doc.newPage('Formulir Berlangganan & Perjanjian Layanan Induk', `Registration Form & Master Services Agreement - ${input.number}`)
  doc.text('Dokumen ini wajib diisi pada saat pelanggan pertama kali melakukan registrasi berlangganan layanan PT Media Cepat Indonesia.', { size: 8.2, color: GREY })

  doc.section('Informasi Perusahaan / Company Information')
  doc.row('Nama perusahaan atau instansi / Company', c.name)
  doc.row('Jenis Usaha / Type of Business', c.industry || '-')
  doc.row('Domisili Usaha / Principal Place', c.site || input.project.site)
  doc.row('Alamat / Address', c.site || input.project.site)
  doc.row('NPWP 16 Digit', c.npwp || '-')
  doc.row('Telpon / Phone', c.picPhone || '-')
  doc.row('Tanggal Registrasi', longDate(input.date))

  doc.section('Penanggung Jawab Perusahaan / Authorized Person')
  doc.row('Nama', c.picName || '-')
  doc.row('Jabatan', c.industry || 'PIC Pelanggan')
  doc.row('Telpon & No. HP', c.picPhone || '-')

  doc.section('Penanggung Jawab Pembayaran / Payment Person')
  doc.row('Nama', c.picName || '-')
  doc.row('Jabatan', 'PIC Pembayaran')
  doc.row('Telpon & No. HP', c.picPhone || '-')

  doc.section('Ketentuan / Terms')
  const clauses: [string, string][] = [
    ['PASAL 1 - DEFINISI', `RAPID NETWORK adalah PT. MEDIA CEPAT INDONESIA, penyedia layanan telekomunikasi, berkedudukan di ${doc.company.headOffice || '-'}. PELANGGAN adalah pihak yang berlangganan Jasa dari RAPID NETWORK sebagaimana dijelaskan pada Formulir Aktivasi Berlangganan (FAB).`],
    ['PASAL 2 - RUANG LINGKUP', 'RAPID NETWORK menyediakan Jasa kepada PELANGGAN termasuk pemasangan dan pengaktifan sirkuit yang dibutuhkan, sesuai dengan Jasa yang dipesan pada Formulir Aktivasi Berlangganan (FAB).'],
    ['PASAL 3 - HAK DAN KEWAJIBAN', 'RAPID NETWORK berkewajiban menjaga kualitas layanan sesuai SLA yang disepakati. PELANGGAN berkewajiban membayar biaya berlangganan sesuai skema pembayaran pada FAB.'],
    ['PASAL 4 - PELANGGARAN', 'Apabila PELANGGAN menggunakan Jasa untuk kepentingan yang melanggar hukum, RAPID NETWORK berhak menghentikan layanan sesuai ketentuan perundang-undangan.'],
    ['PASAL 5 - PENUTUP', 'Perjanjian ini berlaku sejak ditandatangani dan merupakan kesepakatan yang mengikat kedua belah pihak.'],
  ]
  for (const [title, body] of clauses) {
    doc.ensure(46)
    doc.space(4)
    doc.text(title, { size: 9.2, bold: true, color: NAVY })
    doc.text(body, { size: 9 })
  }

  doc.section('Lampiran / Attachment')
  doc.row('No. Kontrak / Contract ID', input.number)
  doc.row('Tanggal Kontrak', longDate(input.date))
  doc.row('Nama Pelanggan', c.name)
  doc.row('Customer ID', c.customerId)
  doc.row('Alamat', c.site || input.project.site)
  doc.signatures(
    { org: c.name, role: 'Pelanggan / Subscriber', name: partyName(input) },
    { org: 'PT Media Cepat Indonesia (Rapid Network)', role: input.signer.role, name: input.signer.name },
    'Jakarta',
    longDate(input.date),
  )
}

/* ----------------------------- Dokumen umum ---------------------------- */

function buildGeneral(doc: Doc, input: PdfDocInput) {
  const titles: Record<string, string> = { QUO: 'Surat Penawaran / Quotation', PO: 'Purchase Order', RPT: 'Laporan Delivery' }
  doc.newPage(titles[input.type] || input.type, `Nomor: ${input.number}`)
  doc.row('Nomor Dokumen', input.number)
  doc.row('Tanggal', longDate(input.date))
  doc.row('Pelanggan', input.customer.name)
  doc.row('Customer ID', input.customer.customerId)
  doc.row('Project', `${input.project.code} - ${input.project.name}`)
  if (input.workOrder) {
    doc.row('Work Order', input.workOrder.number)
    doc.row('Layanan', input.workOrder.serviceName)
    doc.row('Kapasitas', input.workOrder.capacity || '-')
  }
  doc.row('Status', input.status)
  doc.row('Catatan', input.note || '-')
  doc.section('Isi Dokumen')
  doc.text(input.text || '-', { size: 9.4 })
  doc.signatures(
    { org: input.company.org, role: 'Penyedia / Supplier', name: input.signer.name },
    { org: input.customer.name, role: 'Pelanggan / Customer', name: input.customer.picName || input.customer.name },
    'Jakarta',
    longDate(input.date),
  )
}

/**
 * Versi teks dari isi templat dokumen. Dipakai sebagai isi dokumen saat generate,
 * supaya dokumen yang dibuat langsung terisi (bukan kosong).
 */
export function buildDocumentText(input: PdfDocInput): string {
  const wo = input.workOrder
  const c = input.customer
  const date = longDate(input.date)
  const line = (label: string, value: string | null | undefined) => `${label.padEnd(30, '.')} : ${value || '-'}`
  const header = [input.company.org, input.company.headOffice || '', `email: ${input.company.email || ''} | Phone: ${input.company.phone || ''}`, '']

  if (input.type === 'BAST') {
    return [
      ...header,
      'BERITA ACARA SERAH TERIMA (BAST)',
      `Nomor: ${input.number}`,
      '',
      `Berita Acara Serah Terima (BAST) Aktivasi Layanan ini dibuat dan ditandatangani pada hari ${weekday(input.date)}, ${date}.`,
      '',
      'PIHAK PERTAMA',
      line('Nama', input.signer.name),
      line('Perusahaan', 'PT Media Cepat Indonesia (Rapid Network)'),
      line('Jabatan', input.signer.role),
      '',
      'PIHAK KEDUA',
      line('Customer ID', c.customerId),
      line('SID', input.service?.sid),
      line('Perusahaan / Instansi', c.name),
      line('Alamat', siteAddress(input)),
      line('Penanggung Jawab', c.picName),
      line('No. Telp/HP', c.picPhone || wo?.phone),
      '',
      `Dengan ini PIHAK PERTAMA menyatakan bahwa ${activityOption(wo?.category || 'NEW').toLowerCase()} layanan ${wo?.serviceName || input.project.name} kepada PIHAK KEDUA telah selesai dilaksanakan.`,
      '',
      'LAMPIRAN I - DATA TEKNIS AKTIVASI',
      line('Jenis Layanan', wo?.serviceName),
      line('Lokasi Layanan', siteAddress(input)),
      line('Kapasitas / BW', wo?.capacity || input.service?.capacity),
      line('Nomor Work Order', wo?.number),
      line('Tanggal Aktivasi', wo?.activeDate ? longDate(wo.activeDate) : date),
      line('Project', `${input.project.code} - ${input.project.name}`),
      '',
      `Jakarta, ${date}`,
      c.name,
      c.industry || 'PIC Pelanggan',
      '',
      '',
      (c.picName || c.name).toUpperCase(),
      '',
      'PT MEDIA CEPAT INDONESIA',
      input.signer.role,
      '',
      '',
      input.signer.name.toUpperCase(),
    ].join('\n')
  }

  if (input.type === 'FAB') {
    const recurring = digits(input.msa?.billing?.recurring)
    const install = digits(input.msa?.billing?.install)
    const subtotal = recurring + install
    return [
      ...header,
      'FORMULIR AKTIVASI BERLANGGANAN (FAB)',
      `Subscription Activation Form - ${input.number}`,
      '',
      'INFORMASI PELANGGAN',
      line('Nama perusahaan', c.name),
      line('Alamat', siteAddress(input)),
      line('No. Perjanjian Layanan Induk (MSA)', input.msa?.number),
      line('Tanggal Kontrak PLI / MSA', input.msa?.date ? longDate(input.msa.date) : '-'),
      line('Customer ID', c.customerId),
      line('Tanggal Pengisian', date),
      '',
      'INFORMASI LAYANAN',
      line('Jenis Aktivitas', activityOption(wo?.category || 'NEW')),
      line('Pilihan Layanan', connectivityOption(input)),
      line('Layanan', wo?.serviceName || input.project.name),
      line('Kapasitas', wo?.capacity || input.service?.capacity),
      line('Jumlah', '1'),
      line('Tanggal Kesiapan Layanan', wo?.activeDate ? longDate(wo.activeDate) : 'Segera'),
      '',
      'INFORMASI TEKNIS',
      line('Alamat Asal (Point A)', input.company.headOffice),
      line('Alamat Tujuan (Point Z)', siteAddress(input)),
      line('SID / CID', `${input.service?.sid || '-'} / ${input.service?.cid || c.customerId}`),
      line('VLAN / Router', `${input.service?.vlan || '-'} / ${input.service?.router || '-'}`),
      line('ASN', input.service?.asn),
      line('SLA', 'Sesuai Kontrak Induk (PLI)'),
      '',
      'INFORMASI PEMBAYARAN',
      line('Mata Uang', 'Indonesia Rupiah (IDR)'),
      line('Skema Pembayaran', 'Pascabayar / Postpaid'),
      line('Installation Fee', rupiah(install)),
      line(`Biaya Bulanan — ${wo?.serviceName || 'Layanan'}`, rupiah(recurring)),
      line('Grand Total', rupiah(subtotal)),
      line('PPn 11%', rupiah(Math.round(subtotal * 0.11))),
      line('Grand Total + VAT', rupiah(subtotal + Math.round(subtotal * 0.11))),
      '',
      'Rekening: BANK CENTRAL ASIA (BCA) - MEDIA CEPAT INDONESIA PT - 131-1220000',
      '',
      'Dengan ini PT Media Cepat Indonesia (Rapid Network) dan Pelanggan menyatakan seluruh informasi pada FAB ini akurat dan merupakan bagian dari Perjanjian Layanan Induk (PLI).',
      '',
      `Jakarta, ${date}`,
      c.name,
      'PELANGGAN / Customer',
      '',
      '',
      (c.picName || c.name).toUpperCase(),
      '',
      'PT Media Cepat Indonesia (Rapid Network)',
      `PENYEDIA / Supplier - ${input.signer.role}`,
      '',
      '',
      input.signer.name.toUpperCase(),
    ].join('\n')
  }

  if (input.type === 'MSA') {
    return [
      ...header,
      'FORMULIR BERLANGGANAN & PERJANJIAN LAYANAN INDUK (MSA)',
      `Number: ${input.number}`,
      '',
      'INFORMASI PERUSAHAAN',
      line('Nama perusahaan', c.name),
      line('Jenis Usaha', c.industry),
      line('Alamat', c.site || input.project.site),
      line('NPWP', c.npwp),
      line('Telpon', c.picPhone),
      line('Tanggal Registrasi', date),
      '',
      'PENANGGUNG JAWAB PERUSAHAAN',
      line('Nama', c.picName),
      line('Jabatan', c.industry || 'PIC Pelanggan'),
      line('Telpon & No. HP', c.picPhone),
      '',
      'KETENTUAN',
      `PASAL 1 - DEFINISI`,
      `RAPID NETWORK adalah PT. MEDIA CEPAT INDONESIA, penyedia layanan telekomunikasi, berkedudukan di ${input.company.headOffice || '-'}.`,
      `PASAL 2 - RUANG LINGKUP`,
      'RAPID NETWORK menyediakan Jasa kepada PELANGGAN termasuk pemasangan dan pengaktifan sirkuit sesuai Formulir Aktivasi Berlangganan (FAB).',
      `PASAL 3 - HAK DAN KEWAJIBAN`,
      'Kedua pihak wajib memenuhi hak dan kewajiban sesuai SLA yang disepakati.',
      `PASAL 4 - PELANGGARAN`,
      'Penggunaan Jasa yang melanggar hukum memberi hak kepada RAPID NETWORK untuk menghentikan layanan.',
      `PASAL 5 - PENUTUP`,
      'Perjanjian ini berlaku sejak ditandatangani dan mengikat kedua belah pihak.',
      '',
      `Jakarta, ${date}`,
      c.name,
      'Pelanggan / Subscriber',
      '',
      '',
      (c.picName || c.name).toUpperCase(),
      '',
      'PT Media Cepat Indonesia (Rapid Network)',
      input.signer.role,
      '',
      '',
      input.signer.name.toUpperCase(),
    ].join('\n')
  }

  return [
    ...header,
    `${input.type} — ${input.number}`,
    '',
    line('Tanggal', date),
    line('Pelanggan', c.name),
    line('Customer ID', c.customerId),
    line('Project', `${input.project.code} - ${input.project.name}`),
    line('Work Order', wo?.number),
    line('Layanan', wo?.serviceName),
    line('Kapasitas', wo?.capacity),
    line('Status', input.status),
    line('Catatan', input.note),
    '',
    input.text || 'Isi dokumen belum diisi.',
  ].join('\n')
}

export async function buildDocumentPdf(input: PdfDocInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`${input.type} ${input.number}`)
  pdf.setAuthor(input.company.org)
  pdf.setSubject(input.customer.name)
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const logo = await loadLogo(pdf)
  const doc = new Doc(pdf, regular, bold, logo, input.company)

  if (input.type === 'FAB') buildFab(doc, input)
  else if (input.type === 'BAST') buildBast(doc, input)
  else if (input.type === 'MSA') buildMsa(doc, input)
  else buildGeneral(doc, input)

  doc.drawFooter()
  return pdf.save()
}
