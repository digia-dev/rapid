import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser, searchParams } from '@/lib/api'
import { isoDate } from '@/lib/format'

export const dynamic = 'force-dynamic'

// URL: /api/work-orders/{id}/text — id dibaca dari path agar stabil di semua mode Next.
export async function GET(request: Request, _context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    await requireUser(request)
    const segments = new URL(request.url).pathname.split('/').filter(Boolean)
    const id = segments[segments.length - 2] || ''
    const wo = await prisma.workOrder.findUnique({
      where: { id },
      select: { number: true, textJson: true, textWo: true, project: { select: { code: true } } },
    })
    if (!wo) throw new HttpError(404, 'Work order tidak ditemukan')
    const text = readLegacyText(wo.textJson) || head(wo.textWo, 2000) || ''
    void searchParams(request.url)
    return {
      number: wo.number,
      project: wo.project.code,
      text,
      generatedAt: isoDate(new Date()),
      letterhead: {
        company: 'PT Media Cepat Indonesia',
        brand: 'Rapid Network',
        address: 'Jl. Anggrek No.91F Gandasuli, Kec. Brebes, Jawa Tengah 52215',
        phone: '(0283) 617 4011',
        website: 'rapid.net.id',
      },
    }
  })
}

type InlineNode = { type: string; value?: string; children?: string[] }
type BlockNode = { type: string; value?: string; children?: (InlineNode | BlockNode)[] }

/** Flatten the stored document tree (paragraphs containing inline tokens) back into plain text. */
function renderNodes(nodes: BlockNode[] | undefined, depth = 0): string {
  if (!nodes || depth > 6) return ''
  return nodes
    .map((node) => {
      if (node.type === 'hardbreak') return '\n'
      if (node.type === 'str') return node.value || ''
      if (node.type === 'seq') return (node.children as string[] | undefined)?.filter((c) => c !== 'TIDAK-DIKETAHUI').slice(-1)[0] || ''
      return renderNodes(node.children as BlockNode[] | undefined, depth + 1)
    })
    .join('')
}

/** Render a paragraph carrying hardbreak tokens as separate lines. */
function renderBlock(node: BlockNode, depth = 0): string {
  if (depth > 6 || !node.children) return ''
  return (node.children as BlockNode[])
    .map((child) => {
      if (child.type === 'str') return child.value || ''
      if (child.type === 'seq') return (child.children as unknown as string[] | undefined)?.slice(-1)[0] || ''
      if (child.type === 'hardbreak') return '\n'
      return renderBlock(child, depth + 1)
    })
    .join('')
}

/** The work order letter stored as a structured document (paragraphs with inline tokens). */
function readLegacyText(json: string | null): string {
  if (!json) return ''
  try {
    const payload = JSON.parse(json) as { text?: string; nodes?: { children?: BlockNode[] }; document?: BlockNode[] }
    const nodes = payload.nodes?.children || payload.document
    if (nodes?.length) {
      const blocks: string[] = []
      if (nodes[0]?.type === 'doc') {
        for (const node of nodes) blocks.push(node.type === 'hardbreak' ? '' : renderBlock(node))
      } else {
        const flat = renderNodes(nodes)
        blocks.push(...flat.split('\n'))
      }
      return cleanUp(blocks.join('\n'))
    }
    if (typeof payload.text === 'string' && payload.text.trim()) return payload.text
    return ''
  } catch {
    return ''
  }
}

function cleanUp(value: string): string {
  return value
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/={4,}/g, '')
    .trim()
}

function head(value: string | null, max: number): string {
  if (!value) return ''
  return value.length > max ? `${value.slice(0, max)}…` : value
}
