import { prisma } from '@/lib/db'
import { HttpError, handle, requireUser } from '@/lib/api'
import { isoDate, parseInputDate, titleCase } from '@/lib/format'
import { assertCan, logActivity } from '@/lib/queries'
import { surveySchema, zodErrors } from '@/lib/validators'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  return handle(async () => {
    const user = await requireUser(request)
    assertCan(user, 'Survey', 'create')
    const body = await request.json().catch(() => ({}))
    const parsed = surveySchema.safeParse(body)
    if (!parsed.success) throw new HttpError(400, 'Data survey belum lengkap', zodErrors(parsed.error))
    const input = parsed.data
    const project = await prisma.project.findUnique({ where: { id: input.projectId } })
    if (!project) throw new HttpError(404, 'Project tidak ditemukan')
    const date = parseInputDate(input.date) || new Date()
    const count = await prisma.survey.count()
    const number = `SRV/3174/${date.getUTCFullYear()}/${String(count + 1).padStart(4, '0')}`
    const survey = await prisma.survey.create({
      data: {
        id: `K${Date.now().toString(36)}`,
        number,
        workOrderId: input.workOrderId || null,
        projectId: project.id,
        branchId: project.branchId,
        surveyorId: input.surveyorId || user.id,
        date,
        status: input.status || 'draft',
        observations: input.observations || null,
        distance: input.distance || null,
        core: input.core || null,
        rx: input.rx || null,
        los: input.los || null,
        recommendation: input.recommendation || null,
        constraint: input.constraint || null,
      },
    })
    await logActivity(user.id, project.id, 'SURVEY', `Membuat survey ${survey.number} (${titleCase(survey.status)})`)
    return { id: survey.id, number: survey.number, date: isoDate(survey.date) }
  })
}
