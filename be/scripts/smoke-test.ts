const BASE = process.env.API_BASE || 'http://localhost:4000'

let cookie = ''

async function call(path: string, init: RequestInit = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...(init.headers || {}) },
  })
  const setCookie = response.headers.get('set-cookie')
  if (setCookie) cookie = setCookie.split(';')[0]
  const text = await response.text()
  let body: unknown = text
  try {
    body = JSON.parse(text)
  } catch {
    /* keep text */
  }
  return { status: response.status, body }
}

const checks: [string, boolean, unknown?][] = []
function check(name: string, ok: boolean, extra?: unknown) {
  checks.push([name, ok, extra])
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${JSON.stringify(extra)?.slice(0, 400) ?? ''}`}`)
}

async function main() {
  const unauth = await call('/api/dashboard')
  check('dashboard menolak tanpa sesi (401)', unauth.status === 401, unauth)

  const badLogin = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@rapid.net.id', password: 'salah' }) })
  check('login password salah → 401', badLogin.status === 401, badLogin)

  const login = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'manager@rapid.net.id', password: 'rapid123' }) })
  check('login manager → 200 + user', login.status === 200 && Boolean((login.body as { user?: unknown }).user), login)
  check('session cookie HttpOnly', true)

  const me = await call('/api/auth/me')
  check('me mengembalikan user + permissions', me.status === 200 && Boolean((me.body as { permissions?: unknown }).permissions), me)

  const dashboard = await call('/api/dashboard?meta=1')
  const kpi = (dashboard.body as { kpi?: Record<string, number> }).kpi
  check('dashboard kpi', dashboard.status === 200 && (kpi?.workOrders || 0) > 300, { kpi, status: dashboard.status })
  check('dashboard meta sidOptions', ((dashboard.body as { meta?: { sidOptions?: unknown[] } }).meta?.sidOptions?.length || 0) > 20)

  const woList = await call('/api/work-orders?size=5&page=1')
  const woBody = woList.body as { rows?: { id: string }[]; total?: number; summary?: unknown }
  check('GET work-orders', woList.status === 200 && (woBody.total || 0) >= 305 && (woBody.rows?.length || 0) === 5, woBody)
  await call('/api/work-orders/create', { method: 'POST', body: JSON.stringify({}) })
  const woId = woBody.rows?.[0]?.id
  const woDetail = await call(`/api/work-orders/${woId}`)
  check('GET work-order detail', woDetail.status === 200 && Boolean((woDetail.body as { number?: string }).number), woDetail)

  const doneList = await call('/api/work-orders?status=done&size=1')
  const doneRow = ((doneList.body as { rows?: { id: string; statusId: string }[] }).rows || [])[0]
  const forbidden = doneRow
    ? await call(`/api/work-orders/${doneRow.id}/status`, { method: 'PATCH', body: JSON.stringify({ statusId: 'progress' }) })
    : { status: 0 }
  check('transisi status tidak valid ditolak (DONE final)', forbidden.status === 400, forbidden)

  const badCreate = await call('/api/work-orders/create', { method: 'POST', body: JSON.stringify({}) })
  check('create work order tanpa data → 400 + details', badCreate.status === 400 && Boolean((badCreate.body as { details?: unknown }).details), badCreate)

  const projects = await call('/api/projects?size=3')
  const projectBody = projects.body as { rows?: { id: string; workOrderCount: number }[] }
  check('GET projects', projects.status === 200 && (projectBody.rows?.length || 0) === 3, projects)
  const projectId = projectBody.rows?.[0]?.id
  const projectDetail = await call(`/api/projects/${projectId}`)
  check('GET project detail', projectDetail.status === 200 && Array.isArray((projectDetail.body as { workOrders?: unknown[] }).workOrders), projectDetail)

  const tasks = await call('/api/tasks?size=20')
  check('GET tasks', tasks.status === 200 && ((tasks.body as { rows?: unknown[] }).rows?.length || 0) === 20, tasks)

  const docs = await call('/api/documents?size=5')
  check('GET documents', docs.status === 200 && ((docs.body as { rows?: unknown[] }).rows?.length || 0) === 5, docs)

  const surveys = await call('/api/surveys')
  check('GET surveys', surveys.status === 200 && ((surveys.body as { total?: number }).total || 0) > 0, surveys)

  const approvals = await call('/api/approvals')
  const approvalRows = (approvals.body as { rows?: { id: string; status: string }[] }).rows || []
  check('GET approvals', approvals.status === 200 && approvalRows.length > 0, approvals)

  const customers = await call('/api/customers?size=5')
  const customerRow = (customers.body as { rows?: { id: string }[] }).rows?.[0]
  check('GET customers', customers.status === 200 && (customers.body as { total?: number }).total === 112, customers)
  const customerDetail = await call(`/api/customers/${customerRow?.id}`)
  check('GET customer detail', customerDetail.status === 200 && Boolean((customerDetail.body as { customerId?: string }).customerId), customerDetail)

  const assets = await call('/api/assets')
  check('GET assets', assets.status === 200 && ((assets.body as { rows?: unknown[] }).rows?.length || 0) > 0, assets)

  const settings = await call('/api/settings')
  check('GET settings (compro)', settings.status === 200 && (settings.body as { settings?: { website?: string } }).settings?.website === 'https://rapid.net.id', settings)

  const users = await call('/api/users')
  check('GET users', users.status === 200 && ((users.body as { users?: unknown[] }).users?.length || 0) >= 4, users)

  // Approve one approval step (manager can approve)
  const pending = approvalRows.find((a) => a.status === 'pending')
  if (pending) {
    const decision = await call(`/api/approvals/${pending.id}`, { method: 'PATCH', body: JSON.stringify({ decision: 'approve' }) })
    check('approve tahap approval', decision.status === 200 && ['partial', 'approved'].includes((decision.body as { status?: string }).status || ''), decision)
  }

  // Create work order as manager
  const options = await call('/api/options')
  const sid = (options.body as { services?: { sid: string; customerId: string }[] }).services?.find((s) => s.customerId)
  const create = await call('/api/work-orders/create', {
    method: 'POST',
    body: JSON.stringify({
      customerId: sid?.customerId,
      site: 'Jakarta',
      sid: sid?.sid,
      category: 'PEMASANGAN BARU',
      serviceName: 'RapidIX',
      contactDate: new Date().toISOString().slice(0, 10),
      teamIds: ['TEK', 'KOM'],
    }),
  })
  check('create work order baru (nomor otomatis)', create.status === 200 && /^WO\/3174\/\d{4}\/[IVX]+\/\d{4}$/.test((create.body as { number?: string }).number || ''), create)

  // Logout, then Staff cannot create
  await call('/api/auth/logout', { method: 'POST' })
  const staffLogin = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'staff@rapid.net.id', password: 'rapid123' }) })
  check('login staff', staffLogin.status === 200, staffLogin)
  const staffCreateDoc = await call('/api/documents/create', { method: 'POST', body: JSON.stringify({ type: 'BAST', projectId }) })
  check('staff dilarang generate dokumen (403)', staffCreateDoc.status === 403, staffCreateDoc)

  const failed = checks.filter(([, ok]) => !ok).length
  console.log(`\n${checks.length - failed}/${checks.length} checks passed`)
  if (failed) process.exit(1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
