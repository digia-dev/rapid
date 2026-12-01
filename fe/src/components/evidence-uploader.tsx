'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, ClipboardPaste, ImagePlus, Loader2, X } from 'lucide-react'
import { api } from '@/lib/api'
import { useUI } from '@/lib/ui'

/**
 * Bukti pekerjaan: tempel (Ctrl+V), pilih gambar, atau buka kamera.
 * Hasil dikompres lalu disimpan sebagai lampiran task berbentuk data URL.
 */

type Picked = { name: string; dataUrl: string; size: number }

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif']
const MAX_SOURCE_BYTES = 12 * 1024 * 1024
const TARGET_BYTES = 600 * 1024

export function EvidenceUploader({
  taskId,
  onUploaded,
  onError,
}: {
  taskId: string
  onUploaded?: () => void
  onError?: (message: string) => void
}) {
  const { toast } = useUI()
  const [picked, setPicked] = useState<Picked[]>([])
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const pasteRef = useRef<HTMLDivElement>(null)

  const report = useCallback(
    (message: string, type: 'ok' | 'err' = 'err') => {
      if (onError && type === 'err') onError(message)
      else toast(message, type)
    },
    [onError, toast],
  )

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files || [])
      const images = list.filter((file) => file.type.startsWith('image/'))
      if (!images.length) {
        report('Hanya file gambar (JPG/PNG/WebP) yang didukung.')
        return
      }
      const results: Picked[] = []
      for (const file of images) {
        if (file.size > MAX_SOURCE_BYTES) {
          report(`${file.name} lebih dari 12 MB.`)
          continue
        }
        try {
          const compressed = await compressImage(file)
          results.push({ name: file.name || 'foto-bukti.jpg', dataUrl: compressed, size: compressed.length })
        } catch {
          report(`Gagal membaca ${file.name}.`)
        }
      }
      if (results.length) setPicked((current) => [...current, ...results])
    },
    [report],
  )

  // Tempel dari clipboard (desktop: Ctrl+V; keyboard HP dengan dukungan clipboard juga jalan).
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = Array.from(event.clipboardData?.items || [])
      const files = items.filter((item) => item.kind === 'file').map((item) => item.getAsFile()).filter(Boolean) as File[]
      if (files.length) {
        event.preventDefault()
        addFiles(files)
      }
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [addFiles])

  const save = async () => {
    if (!picked.length) return
    setBusy(true)
    let saved = 0
    for (const item of picked) {
      try {
        await api.patch(`/api/tasks/${taskId}/detail`, { attach: item.dataUrl, name: item.name })
        saved += 1
      } catch (error) {
        report(error instanceof Error ? error.message : `Gagal menyimpan ${item.name}.`)
      }
    }
    setBusy(false)
    if (saved) {
      setPicked((current) => current.slice(saved))
      toast(`${saved} bukti tersimpan`, 'ok')
      onUploaded?.()
    }
  }

  return (
    <div
      ref={pasteRef}
      className={`evidence-drop ${dragging ? 'over' : ''}`}
      tabIndex={-1}
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        if (event.dataTransfer?.files?.length) addFiles(event.dataTransfer.files)
      }}
    >
      {picked.length ? (
        <div className="evidence-previews">
          {picked.map((item, index) => (
            <figure key={`${item.name}-${index}`}>
              <img src={item.dataUrl} alt={item.name} />
              <button type="button" aria-label={`Hapus ${item.name}`} onClick={() => setPicked((current) => current.filter((_, i) => i !== index))}>
                <X size={13} />
              </button>
            </figure>
          ))}
        </div>
      ) : (
        <p className="evidence-hint">
          Tempel gambar dengan <kbd>Ctrl</kbd> + <kbd>V</kbd>, pilih dari galeri, atau ambil lewat kamera. Gambar dikompres otomatis.
        </p>
      )}

      <div className="evidence-actions">
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          <ImagePlus size={16} /> Pilih gambar
        </button>
        <button type="button" className="btn" onClick={() => cameraRef.current?.click()}>
          <Camera size={16} /> Kamera
        </button>
        <button type="button" className="btn gh" onClick={() => pasteRef.current?.focus()}>
          <ClipboardPaste size={16} /> Tempel
        </button>
        {picked.length ? (
          <button type="button" className="btn pri" disabled={busy} onClick={save}>
            {busy ? <Loader2 size={16} className="spin" /> : null}
            Simpan {picked.length} bukti
          </button>
        ) : null}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        multiple
        hidden
        onChange={(event) => {
          if (event.target.files) addFiles(event.target.files)
          event.target.value = ''
        }}
      />
      {/* `capture` membuka kamera belakang langsung di ponsel. */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          if (event.target.files) addFiles(event.target.files)
          event.target.value = ''
        }}
      />
    </div>
  )
}

/** Kompres ke JPEG dengan sisi terpanjang maks 1600px sampai di bawah TARGET_BYTES. */
async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  let maxSide = 1600
  let quality = 0.82
  let output = ''
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas tidak tersedia')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    output = canvas.toDataURL('image/jpeg', quality)
    if (output.length <= TARGET_BYTES) break
    maxSide = Math.round(maxSide * 0.75)
    quality = Math.max(0.5, quality - 0.12)
  }
  bitmap.close?.()
  return output
}
