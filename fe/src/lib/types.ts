export type Customer = { id: string; customerId: string; name: string; alias: string | null; site: string | null; status: string }
export type Service = { id: string; name: string; productId: string; bandwidth: string }
export type Product = { id: string; name: string }
export type StatusRow = { id: string; name: string; color: string }
export type Branch = { id: string; name: string; city: string }
export type Team = { id: string; name: string }
export type UserLite = { id: string; name: string; role: string; branchId: string | null }
export type SidOption = {
  sid: string
  customerId: string
  cid: string
  serviceName: string
  capacity: string | null
  customerName: string
  site: string
  projectId: string
  status: string
}

export type Meta = {
  customers: Customer[]
  services: Service[]
  products: Product[]
  statuses: StatusRow[]
  branches: Branch[]
  teams: Team[]
  users: UserLite[]
  categories: string[]
  sidOptions: SidOption[]
}

export type TaskRow = {
  id: string
  number: string | null
  title: string
  description: string | null
  status: string
  priority: string
  teamId: string
  teamName: string
  assignee: { id: string; name: string } | null
  workOrderId: string
  workOrderNumber: string
  category: string
  projectCode: string
  site: string
  customerName: string
  contactDate: string | null
  dueDate: string | null
  overdue: boolean
  evidence?: string | null
}

export type WorkOrderRow = {
  id: string
  number: string
  title: string
  date: string | null
  dueDate: string | null
  overdue: boolean
  category: string
  categoryLabel: string
  serviceName: string
  serviceType: string | null
  capacity: string | null
  sid: string | null
  customerId: string
  customerName: string
  cid: string | null
  projectId: string
  projectCode: string
  site: string
  statusId: string
  statusName: string
  statusColor: string
  picName: string | null
  installationAddress: string | null
  activeDate: string | null
  notes: string | null
  teamIds: string[]
  taskTotal: number
  taskDone: number
  transitions: { id: string; label: string }[]
}

export type ProjectRow = {
  id: string
  code: string
  name: string
  site: string
  status: string
  progress: number
  startDate: string | null
  dueDate: string | null
  completedAt: string | null
  description: string | null
  managerId: string | null
  manager: string | null
  customer: { id: string; customerId: string; name: string; status: string }
  branch: string | null
  serviceCount: number
  serviceNames: string[]
  workOrderCount: number
  activeWorkOrders: number
  surveyCount: number
  documentCount: number
  missingDocuments: string[]
  overdue: boolean
  priority: string
  stage: string
}

export type Page<T> = { rows: T[]; total: number; page: number; pages: number; size: number }

export type DashboardData = {
  kpi: {
    activeProjects: number
    totalProjects: number
    workOrders: number
    workOrdersProgress: number
    overdueProjects: number
    completedWorkOrders: number
    pendingApprovals: number
    activeCustomers: number
    surveys: number
    tasks: number
    tasksDone: number
  }
  statusCounts: { id: string; count: number }[]
  categoryCounts: { category: string; count: number }[]
  monthly: { month: string; created: number; done: number }[]
  byTeam: { id: string; total: number; done: number; open: number }[]
  recentWorkOrders: {
    id: string
    number: string
    customerName: string
    category: string
    serviceName: string
    statusId: string
    statusName: string
    statusColor: string
    date: string | null
    taskTotal: number
    taskDone: number
  }[]
  pendingApprovalRows: { id: string; title: string; requester: string | null; date: string | null; ref: string }[]
  activities: { id: string; detail: string; action: string; user: string; project: string | null; at: string }[]
  role: string
  scope: string
}

export type SettingsData = {
  settings: Record<string, string>
  teams: { id: string; name: string; description?: string | null }[]
  services: { id: string; name: string; productId: string; productName: string; description: string; bandwidth: string; status: string; activeInstances: number }[]
  products: { id: string; name: string; activeInstances: number }[]
  roles: string[]
}
