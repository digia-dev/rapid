import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { assertCan, logActivity, loadMeta } from '@/lib/queries'
import { addDays, DEFAULT_WO_DAYS, isoDate, nextWorkOrderNumber, parseInputDate, titleCase } from '@/lib/format'
import { workOrderCreateSchema, zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Work Order', 'create')
    const body = await request.json().catch(() => ({}))
    const parsed = workOrderCreateSchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data work order belum lengkap', zodErrors(parsed.error))
    const input = parsed.data
    const contactDate = parseInputDate(input.contactDate)
    if (!contactDate) throw new HttpError(400, 'Tanggal tidak valid')
    const dueDate = input.dueDate ? parseInputDate(input.dueDate) : addDays(contactDate, DEFAULT_WO_DAYS)
    if (!dueDate) throw new HttpError(400, 'Tenggat tidak valid')
    if (dueDate.getTime() < contactDate.getTime()) throw new HttpError(400, 'Tenggat tidak boleh sebelum tanggal order')

    const customer = await prisma.customer.findFirst({ where: { OR: [{ id: input.customerId }, { customerId: input.customerId }] } })
    if (!customer) throw new HttpError(404, 'Pelanggan tidak ditemukan')

    const service = input.sid
      ? await prisma.projectService.findUnique({ where: { sid: input.sid } })
      : null

    // Project = activity container per customer + site (created on demand)
    let project = await prisma.project.findFirst({ where: { customerId: customer.id, site: input.site } })
    if (!project) {
      const meta = await loadMeta()
      void meta
      const count = await prisma.project.count()
      project = await prisma.project.create({
        data: {
          id: `P${String(count + 1).padStart(4, '0')}`,
          code: `PRJ-2026-${String(count + 1).padStart(3, '0')}`,
          name: `${customer.name} â€” ${input.site}`,
          customerId: customer.id,
          site: input.site,
          branchId: customer.branchId,
          managerId: input.picUserId || user.id,
          status: 'aktif',
          startDate: contactDate,
          description: `Kegiatan layanan untuk ${customer.name} pada site ${input.site}.`,
        },
      })
    }

    if (service && service.projectId !== project.id) {
      project = await prisma.project.findUnique({ where: { id: service.projectId } }) ?? project
    }

    const number = await nextWorkOrderNumber(contactDate)
    const id = `W${Date.now().toString(36)}`
    const created = await prisma.workOrder.create({
      data: {
        id,
        number,
        projectId: project.id,
        serviceId: service?.id || null,
        branchId: customer.branchId,
        creatorId: user.id,
        contactDate,
        dueDate,
        category: input.category,
        serviceName: input.serviceName,
        serviceType: input.serviceType || service?.serviceId || null,
        capacity: input.capacity || service?.capacity || null,
        installationAddress: input.installationAddress || null,
        picName: input.picName || null,
        phone: input.phone || null,
        statusId: input.statusId || 'draft',
        notes: input.notes || null,
        textJson: JSON.stringify({ source: 'manual', createdBy: user.name }),
      },
    })

    // Initial tasks per selected division so progress can be tracked per team
    const teamIds = input.teamIds?.length ? input.teamIds : ['TEK']
    for (const [i, teamId] of teamIds.entries()) {
      await prisma.task.create({
        data: {
          id: `T${Date.now().toString(36)}${i}`,
          workOrderId: created.id,
          projectId: project.id,
          teamId,
          title: `${titleCase(input.category)} â€” ${input.serviceName}`,
          description: `Task otomatis untuk work order ${number} (divisi ${teamId}).`,
          assigneeId: input.picUserId || null,
          creatorId: user.id,
          status: 'todo',
          priority: 'Medium',
          contactDate,
          dueDate,
        },
      })
    }

    await logActivity(user.id, project.id, 'WORK_ORDER', `Membuat work order ${number} (${titleCase(input.category)})`)
    return { id: created.id, number: created.number, projectId: project.id, projectCode: project.code, date: isoDate(created.contactDate), dueDate: isoDate(created.dueDate) }
  })
}
