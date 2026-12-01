'use client'

import { useCallback, useEffect, useState } from 'react'
import { api, qs } from '@/lib/api'
import type { TaskRow } from '@/lib/types'

/**
 * Satu agregator untuk Inbox (approval, task lewat tenggat, dokumen kurang).
 * Semua sumber diambil dari endpoint yang sudah ada supaya tidak ada API baru
 * sebelum schema Notifikasi dibuat.
 */

export type InboxKind = 'task' | 'document'

export type InboxItem = {
  id: string
  kind: InboxKind
  title: string
  meta: string
  href: string
}

export type InboxCounts = { approval: number; task: number; dokumen: number }

type TaskResponse = { rows: TaskRow[] }
type ProjectLite = { id: string; code: string; name: string; customer: { name: string }; missingDocuments: string[] }
type InboxSnapshot = { items: InboxItem[]; approval: number }

export function useInbox() {
  const [state, setState] = useState<InboxSnapshot>({ items: [], approval: 0 })
  const [ready, setReady] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let active = true
    setReady(false)
    fetchInbox()
      .then((snapshot) => {
        if (active) setState(snapshot)
      })
      .catch(() => {
        if (active) setState({ items: [], approval: 0 })
      })
      .finally(() => {
        if (active) setReady(true)
      })
    return () => {
      active = false
    }
  }, [tick])

  const reload = useCallback(() => setTick((value) => value + 1), [])

  const counts: InboxCounts = {
    approval: state.approval,
    task: state.items.filter((item) => item.kind === 'task').length,
    dokumen: state.items.filter((item) => item.kind === 'document').length,
  }

  return { items: state.items, counts, ready, reload }
}

async function fetchInbox(): Promise<InboxSnapshot> {
  const [tasks, projects, approvals] = await Promise.allSettled([
    api.get<TaskResponse>(`/api/tasks${qs({ overdue: 1, size: 50 })}`),
    api.get<{ rows: ProjectLite[] }>(`/api/projects${qs({ size: 200 })}`),
    api.get<{ summary: { pending: number } }>('/api/approvals?size=1'),
  ])

  const items: InboxItem[] = []
  if (tasks.status === 'fulfilled') items.push(...overdueTasks(tasks.value.rows))
  if (projects.status === 'fulfilled') items.push(...incompleteProjects(projects.value.rows))

  return { items, approval: approvals.status === 'fulfilled' ? approvals.value.summary.pending : 0 }
}

function overdueTasks(rows: TaskRow[]): InboxItem[] {
  return rows
    .filter((task) => task.overdue && task.status !== 'done')
    .map((task) => ({
      id: task.id,
      kind: 'task',
      title: task.title,
      meta: `${task.workOrderNumber || '—'} · ${task.teamId}${task.assignee ? ` · ${task.assignee.name}` : ''}`,
      href: `/project/workorders?q=${encodeURIComponent(task.workOrderNumber || '')}`,
    }))
}

function incompleteProjects(rows: ProjectLite[]): InboxItem[] {
  return rows
    .filter((project) => project.missingDocuments.length)
    .map((project) => ({
      id: project.id,
      kind: 'document',
      title: `${project.code} — ${project.name}`,
      meta: `${project.customer.name} · belum: ${project.missingDocuments.join(', ')}`,
      href: `/project/detail/${project.id}/documents`,
    }))
}
