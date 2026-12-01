import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
})

export const workOrderCreateSchema = z.object({
  customerId: z.string().min(1, 'Pelanggan wajib dipilih'),
  site: z.string().trim().min(1, 'Site / lokasi wajib diisi'),
  sid: z.string().trim().optional().nullable(),
  category: z.string().trim().min(1, 'Kategori wajib dipilih'),
  serviceName: z.string().trim().min(1, 'Nama layanan wajib diisi'),
  serviceType: z.string().trim().optional().nullable(),
  capacity: z.string().trim().optional().nullable(),
  installationAddress: z.string().trim().optional().nullable(),
  picName: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  contactDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal tidak valid'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tenggat tidak valid').optional().nullable(),
  statusId: z.enum(['draft', 'progress']).optional(),
  notes: z.string().trim().optional().nullable(),
  teamIds: z.array(z.string()).optional(),
  picUserId: z.string().optional().nullable(),
})

export const workOrderStatusSchema = z.object({
  statusId: z.string().min(1),
  reason: z.string().trim().optional(),
})

export const projectCreateSchema = z.object({
  customerId: z.string().min(1, 'Pelanggan wajib dipilih'),
  site: z.string().trim().min(1, 'Site wajib diisi'),
  name: z.string().trim().optional(),
  description: z.string().trim().optional(),
  managerId: z.string().optional().nullable(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
})

export const projectUpdateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  description: z.string().trim().optional().nullable(),
  managerId: z.string().optional().nullable(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  status: z.enum(['draft', 'aktif', 'selesai', 'ditahan', 'batal']).optional(),
})

export const taskCreateSchema = z.object({
  workOrderId: z.string().min(1, 'Work order wajib dipilih'),
  teamId: z.string().min(1, 'Divisi wajib dipilih'),
  title: z.string().trim().min(3, 'Judul task minimal 3 karakter'),
  description: z.string().trim().optional(),
  assigneeId: z.string().optional().nullable(),
  priority: z.enum(['Critical', 'High', 'Medium', 'Low']).default('Medium'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
})

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(3).optional(),
  description: z.string().trim().optional().nullable(),
  assigneeId: z.string().optional().nullable(),
  teamId: z.string().optional(),
  priority: z.enum(['Critical', 'High', 'Medium', 'Low']).optional(),
  status: z.enum(['todo', 'progress', 'blocked', 'in_review', 'done']).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  evidence: z.string().trim().optional().nullable(),
})

export const surveySchema = z.object({
  workOrderId: z.string().optional().nullable(),
  projectId: z.string().min(1),
  surveyorId: z.string().optional().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  observations: z.string().trim().optional(),
  distance: z.string().trim().optional(),
  core: z.string().trim().optional(),
  rx: z.string().trim().optional(),
  los: z.string().trim().optional(),
  recommendation: z.string().trim().optional(),
  constraint: z.string().trim().optional(),
  status: z.enum(['draft', 'submitted', 'approved', 'rejected']).optional(),
})

export const documentSchema = z
  .object({
    type: z.enum(['QUO', 'PO', 'MSA', 'FAB', 'BAST', 'RPT']),
    projectId: z.string().trim().optional(),
    workOrderId: z.string().optional().nullable(),
    note: z.string().trim().optional(),
  })
  // Dokumen boleh dibuat dari project atau langsung dari work order.
  .refine((input) => Boolean(input.projectId || input.workOrderId), {
    message: 'Pilih work order atau project',
    path: ['workOrderId'],
  })

export const assetMoveSchema = z.object({
  branchId: z.string().min(1, 'Branch tujuan wajib dipilih'),
  note: z.string().trim().min(3, 'Alasan pemindahan wajib diisi'),
})

/** Ubah status aset (mis. dikembalikan ke tersedia atau masuk perawatan). */
export const assetStatusSchema = z.object({
  action: z.enum(['available', 'maintenance']),
  note: z.string().trim().optional(),
})

export const assetAssignSchema = z.object({
  userId: z.string().min(1, 'Penerima wajib dipilih'),
  workOrderId: z.string().optional().nullable(),
  note: z.string().trim().optional(),
})

export const assetCreateSchema = z.object({
  name: z.string().trim().min(1, 'Nama aset wajib diisi'),
  category: z.string().trim().min(1, 'Kategori wajib diisi'),
  brand: z.string().trim().optional(),
  model: z.string().trim().optional(),
  serial: z.string().trim().optional(),
  branchId: z.string().optional(),
  location: z.string().trim().optional(),
  value: z.coerce.number().int().nonnegative().optional(),
})

export const customerSchema = z.object({
  customerId: z.string().trim().optional(),
  name: z.string().trim().min(2, 'Nama pelanggan wajib diisi'),
  alias: z.string().trim().optional(),
  site: z.string().trim().optional(),
  status: z.enum(['Active', 'Dismantle', 'Suspend', 'Unknown']).optional(),
  branchId: z.string().optional(),
  industry: z.string().trim().optional(),
  note: z.string().trim().optional(),
  npwp: z.string().trim().optional(),
  picName: z.string().trim().optional(),
  picPhone: z.string().trim().optional(),
})

export const serviceUpdateSchema = z
  .object({
    id: z.string().trim().min(1, 'ID layanan wajib diisi'),
    status: z.enum(['Active', 'Inactive']).optional(),
    price: z.coerce.number().int().nonnegative().nullable().optional(),
    sla: z.string().trim().max(120, 'SLA maksimal 120 karakter').nullable().optional(),
  })
  .refine((v) => v.status !== undefined || v.price !== undefined || v.sla !== undefined, {
    message: 'Tidak ada perubahan yang dikirim',
  })

export const branchUpdateSchema = z.object({
  id: z.string().trim().min(1, 'ID cabang wajib diisi'),
  status: z.enum(['Active', 'Inactive']).optional(),
  name: z.string().trim().min(2).optional(),
  address: z.string().trim().nullable().optional(),
  province: z.string().trim().nullable().optional(),
})

export const approvalDecisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  comment: z.string().trim().optional(),
})

export const userCreateSchema = z.object({
  name: z.string().trim().min(2, 'Nama wajib diisi'),
  email: z.string().trim().toLowerCase().email('Format email tidak valid'),
  role: z.enum(['Admin', 'Director', 'Manager', 'Staff']),
  branchId: z.string().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  password: z.string().min(6, 'Password minimal 6 karakter').optional(),
})

export const userUpdateSchema = userCreateSchema.partial().extend({
  active: z.boolean().optional(),
})

export const settingSchema = z.record(z.string())

export type FieldErrors = Record<string, string>

export function zodErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {}
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form'
    if (!out[key]) out[key] = issue.message
  }
  return out
}
