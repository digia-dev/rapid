export type InlineNode = { type: string; value?: string; children?: string[] }
export type BlockNode = { type: string; value?: string; children?: (InlineNode | BlockNode)[] }

/** Flatten the stored document tree (paragraphs containing inline tokens) back into plain text. */
export function renderNodes(nodes: BlockNode[] | undefined, depth = 0): string {
  if (!nodes || depth > 6) return ''
  return nodes
    .map((node) => {
      if (node.type === 'hardbreak') return '\n'
      if (node.type === 'str') return node.value || ''
      if (node.type === 'seq') return ((node.children as unknown as string[]) || []).filter((c) => c !== 'TIDAK-DIKETAHUI').slice(-1)[0] || ''
      return renderNodes(node.children as BlockNode[] | undefined, depth + 1)
    })
    .join('')
}

export function cleanUp(value: string): string {
  return value
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/={4,}/g, '')
    .trim()
}
