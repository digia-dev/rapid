import { prisma } from '@/lib/db'
import { requireUser } from '@/lib/api'
import { titleCase } from '@/lib/format'
import { parseMeta } from '@/lib/documents'
import type { PdfDocInput } from '@/lib/pdf/document'

/**
 * Susun data templat PDF (FAB/BAST/MSA/umum) untuk satu dokumen.
 * Rujukan MSA project dipakai sebagai nomor induk dan sumber tarif.
 */
export async function loadPdfInput(request: Request, id: string): Promise<{ input: PdfDocInput; number: string; type: string }> {
  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      project: { include: { customer: true } },
      workOrder: { include: { service: true } },
      creator: { select: { name: true } },
    },
  })
  if (!doc) throw new Error('Dokumen tidak ditemukan')

  const customer = doc.project.customer
  const company = Object.fromEntries((await prisma.setting.findMany()).map((row) => [row.key, row.value]))
  const msaDoc = await prisma.document.findFirst({ where: { projectId: doc.projectId, type: 'MSA' }, orderBy: { date: 'desc' } })
  const msaMeta = msaDoc ? (parseMeta(msaDoc.dataJson) as { billing?: { install?: string; recurring?: string } }) : null
  const requester = await requireUser(request)

  return {
    number: doc.number,
    type: doc.type,
    input: {
      type: doc.type,
      number: doc.number,
      date: doc.date.toISOString().slice(0, 10),
      status: titleCase(doc.status),
      version: doc.version,
      note: doc.note,
      creator: doc.creator?.name || null,
      text: parseMeta(doc.dataJson).text || '',
      customer: {
        name: customer.name,
        customerId: customer.customerId,
        site: customer.site,
        industry: customer.industry,
        picName: customer.picName,
        picPhone: customer.picPhone,
        npwp: customer.npwp,
      },
      project: { code: doc.project.code, name: doc.project.name, site: doc.project.site },
      workOrder: doc.workOrder
        ? {
            number: doc.workOrder.number,
            category: doc.workOrder.category,
            serviceName: doc.workOrder.serviceName,
            serviceType: doc.workOrder.serviceType,
            capacity: doc.workOrder.capacity,
            installationAddress: doc.workOrder.installationAddress,
            picName: doc.workOrder.picName,
            phone: doc.workOrder.phone,
            activeDate: doc.workOrder.activeDate || null,
          }
        : null,
      service: doc.workOrder?.service
        ? {
            sid: doc.workOrder.service.sid,
            cid: doc.workOrder.service.cid,
            serviceName: doc.workOrder.service.serviceName,
            capacity: doc.workOrder.service.capacity,
            vlan: doc.workOrder.service.vlan,
            router: doc.workOrder.service.router,
            asn: doc.workOrder.service.asn,
          }
        : null,
      msa: msaDoc
        ? {
            number: msaDoc.number,
            date: msaDoc.date.toISOString().slice(0, 10),
            billing: msaMeta?.billing ? { install: msaMeta.billing.install ?? null, recurring: msaMeta.billing.recurring ?? null } : null,
          }
        : null,
      company,
      signer: { name: requester.name, role: requester.role === 'Director' ? 'Direktur' : requester.role },
    },
  }
}
