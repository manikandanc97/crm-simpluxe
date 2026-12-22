import { Prisma, TaskPriority, TaskStatus } from "@prisma/client";
import { formatRelativeDate } from "@/lib/server/crm/formatters";
import prisma from "@/lib/server/prisma";

export interface ChecklistItem {
  completed?: boolean;
  [key: string]: unknown;
}

export interface RawTaskJsonRow {
  id: string;
  tenantId: string;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string | Date | null;
  reminderDate?: string | Date | null;
  assignedToId?: string | null;
  createdById?: string | null;
  relatedLeadId?: string | null;
  relatedCustomerId?: string | null;
  relatedMeetingId?: string | null;
  relatedQuotationId?: string | null;
  relatedDealId?: string | null;
  projectId?: string | null;
  tags?: string[] | null;
  checklist?: ChecklistItem[] | null;
  attachments?: unknown[] | null;
  progress?: number | null;
  completedAt?: string | Date | null;
  deletedAt?: string | Date | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  assignedTo?: { id: string; name: string; email: string } | null;
  relatedLead?: {
    id: string;
    name: string;
    company?: string | null;
    email?: string | null;
  } | null;
  relatedCustomer?: {
    id: string;
    name: string;
    company?: string | null;
    email?: string | null;
  } | null;
  relatedMeeting?: { id: string; title?: string; name?: string } | null;
  relatedQuotation?: {
    id: string;
    quoteNumber?: string | null;
    name?: string | null;
    client?: string | null;
    company?: string | null;
    amount?: number | string | null;
  } | null;
  project?: {
    id: string;
    name: string;
    status: string;
  } | null;
}

export interface TaskQueryOptions {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  priority?: string;
  assignedToId?: string;
  createdById?: string;
  relatedLeadId?: string;
  relatedCustomerId?: string;
  projectId?: string;
  tags?: string[];
  startDate?: string;
  endDate?: string;
  sortBy?: string;
  sortOrder?: string;
}

export async function queryTasksForTenant(
  tenantId: string,
  options: TaskQueryOptions = {}
) {
  const page = Math.max(1, options.page || 1);
  const limit = Math.max(1, Math.min(options.limit || 50, 500));
  const offset = (page - 1) * limit;

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);

  const whereConditions: Prisma.Sql[] = [
    Prisma.sql`t."tenantId" = ${tenantId}`,
    Prisma.sql`t."deletedAt" IS NULL`,
  ];

  if (options.search && options.search.trim() !== "") {
    const search = options.search.trim();
    const searchPattern = `%${search}%`;
    whereConditions.push(
      Prisma.sql`(t."title" ILIKE ${searchPattern} OR t."description" ILIKE ${searchPattern} OR ${search} = ANY(t."tags"))`
    );
  }

  if (options.status && options.status !== "all") {
    whereConditions.push(
      Prisma.sql`t."status" = ${options.status.toUpperCase()}::"TaskStatus"`
    );
  }

  if (options.priority && options.priority !== "all") {
    whereConditions.push(
      Prisma.sql`t."priority" = ${options.priority.toUpperCase()}::"TaskPriority"`
    );
  }

  if (options.assignedToId && options.assignedToId !== "all") {
    if (options.assignedToId === "unassigned") {
      whereConditions.push(Prisma.sql`t."assignedToId" IS NULL`);
    } else {
      whereConditions.push(
        Prisma.sql`t."assignedToId" = ${options.assignedToId}`
      );
    }
  }

  if (options.createdById) {
    whereConditions.push(Prisma.sql`t."createdById" = ${options.createdById}`);
  }

  if (options.relatedLeadId) {
    whereConditions.push(
      Prisma.sql`t."relatedLeadId" = ${options.relatedLeadId}`
    );
  }

  if (options.relatedCustomerId) {
    whereConditions.push(
      Prisma.sql`t."relatedCustomerId" = ${options.relatedCustomerId}`
    );
  }

  if (options.projectId) {
    whereConditions.push(Prisma.sql`t."projectId" = ${options.projectId}`);
  }

  if (options.tags && options.tags.length > 0) {
    whereConditions.push(
      Prisma.sql`t."tags" && ARRAY[${Prisma.join(options.tags)}]::text[]`
    );
  }

  if (options.startDate) {
    whereConditions.push(
      Prisma.sql`t."dueDate" >= ${new Date(options.startDate)}`
    );
  }
  if (options.endDate) {
    whereConditions.push(
      Prisma.sql`t."dueDate" <= ${new Date(options.endDate)}`
    );
  }

  const whereSql = Prisma.join(whereConditions, " AND ");

  let orderSql: Prisma.Sql;
  const isDesc = options.sortOrder === "desc";
  switch (options.sortBy) {
    case "createdAt":
      orderSql = isDesc
        ? Prisma.sql`t."createdAt" DESC`
        : Prisma.sql`t."createdAt" ASC`;
      break;
    case "title":
      orderSql = isDesc
        ? Prisma.sql`t."title" DESC, t."createdAt" DESC`
        : Prisma.sql`t."title" ASC, t."createdAt" DESC`;
      break;
    case "priority":
      orderSql = isDesc
        ? Prisma.sql`t."priority" DESC, t."createdAt" DESC`
        : Prisma.sql`t."priority" ASC, t."createdAt" DESC`;
      break;
    case "status":
      orderSql = isDesc
        ? Prisma.sql`t."status" DESC, t."createdAt" DESC`
        : Prisma.sql`t."status" ASC, t."createdAt" DESC`;
      break;
    default:
      orderSql = isDesc
        ? Prisma.sql`t."dueDate" DESC NULLS LAST, t."createdAt" DESC`
        : Prisma.sql`t."dueDate" ASC NULLS LAST, t."createdAt" DESC`;
      break;
  }

  const rawResult = await prisma.$queryRaw<
    Array<{
      tasks_json: RawTaskJsonRow[] | null;
      filtered_count: number;
      total_count: number;
      pending_count: number;
      in_progress_count: number;
      completed_count: number;
      blocked_count: number;
      overdue_count: number;
      due_today_count: number;
    }>
  >`
    WITH filtered_tasks AS (
      SELECT
        t."id",
        t."tenantId",
        t."title",
        t."description",
        t."status",
        t."priority",
        t."dueDate",
        t."reminderDate",
        t."assignedToId",
        t."createdById",
        t."relatedLeadId",
        t."relatedCustomerId",
        t."relatedMeetingId",
        t."relatedQuotationId",
        t."relatedDealId",
        t."projectId",
        t."tags",
        t."checklist",
        t."attachments",
        t."completedAt",
        t."deletedAt",
        t."createdAt",
        t."updatedAt",
        t."progress",
        CASE WHEN u.id IS NOT NULL THEN json_build_object('id', u.id, 'name', u.name, 'email', u.email) ELSE NULL END AS "assignedTo",
        CASE WHEN l.id IS NOT NULL THEN json_build_object('id', l.id, 'name', l.name, 'company', l.company, 'email', l.email) ELSE NULL END AS "relatedLead",
        CASE WHEN c.id IS NOT NULL THEN json_build_object('id', c.id, 'name', c.name, 'company', c.company, 'email', c.email) ELSE NULL END AS "relatedCustomer",
        CASE WHEN m.id IS NOT NULL THEN json_build_object('id', m.id, 'title', m.title) ELSE NULL END AS "relatedMeeting",
        CASE WHEN q.id IS NOT NULL THEN json_build_object('id', q.id, 'quoteNumber', q."quoteNumber", 'client', q.client, 'amount', q.amount::float) ELSE NULL END AS "relatedQuotation",
        CASE WHEN p.id IS NOT NULL THEN json_build_object('id', p.id, 'name', p.name, 'status', p.status) ELSE NULL END AS "project"
      FROM "Task" t
      LEFT JOIN "User" u ON t."assignedToId" = u.id
      LEFT JOIN "Lead" l ON t."relatedLeadId" = l.id
      LEFT JOIN "Customer" c ON t."relatedCustomerId" = c.id
      LEFT JOIN "Meeting" m ON t."relatedMeetingId" = m.id
      LEFT JOIN "Quotation" q ON t."relatedQuotationId" = q.id
      LEFT JOIN "Project" p ON t."projectId" = p.id AND p."tenantId" = t."tenantId" AND p."deletedAt" IS NULL
      WHERE ${whereSql}
      ORDER BY ${orderSql}
      LIMIT ${limit} OFFSET ${offset}
    ),
    filtered_count AS (
      SELECT COUNT(*)::int as count FROM "Task" t WHERE ${whereSql}
    ),
    stats AS (
      SELECT
        COUNT(*)::int as total_count,
        COUNT(CASE WHEN "status" = 'PENDING'::"TaskStatus" THEN 1 END)::int as pending_count,
        COUNT(CASE WHEN "status" = 'IN_PROGRESS'::"TaskStatus" THEN 1 END)::int as in_progress_count,
        COUNT(CASE WHEN "status" = 'COMPLETED'::"TaskStatus" THEN 1 END)::int as completed_count,
        COUNT(CASE WHEN "status" = 'BLOCKED'::"TaskStatus" THEN 1 END)::int as blocked_count,
        COUNT(CASE WHEN "dueDate" < ${now} AND "status" NOT IN ('COMPLETED'::"TaskStatus", 'CANCELLED'::"TaskStatus") THEN 1 END)::int as overdue_count,
        COUNT(CASE WHEN "dueDate" >= ${todayStart} AND "dueDate" < ${todayEnd} THEN 1 END)::int as due_today_count
      FROM "Task"
      WHERE "tenantId" = ${tenantId} AND "deletedAt" IS NULL
    )
    SELECT
      (SELECT COALESCE(json_agg(ft.*), '[]'::json) FROM filtered_tasks ft) AS tasks_json,
      fc.count as filtered_count,
      s.total_count,
      s.pending_count,
      s.in_progress_count,
      s.completed_count,
      s.blocked_count,
      s.overdue_count,
      s.due_today_count
    FROM filtered_count fc, stats s;
  `;

  const row = rawResult[0] || {
    tasks_json: [],
    filtered_count: 0,
    total_count: 0,
    pending_count: 0,
    in_progress_count: 0,
    completed_count: 0,
    blocked_count: 0,
    overdue_count: 0,
    due_today_count: 0,
  };

  const tasksList: RawTaskJsonRow[] = row.tasks_json || [];
  const total = Number(row.filtered_count || 0);
  const totalCount = Number(row.total_count || 0);
  const completedCount = Number(row.completed_count || 0);
  const pendingCount = Number(row.pending_count || 0);
  const inProgressCount = Number(row.in_progress_count || 0);
  const blockedCount = Number(row.blocked_count || 0);
  const overdueCount = Number(row.overdue_count || 0);
  const dueTodayCount = Number(row.due_today_count || 0);

  const taskStats = [
    {
      label: "Total Tasks",
      value: totalCount,
      change: "+0%",
      changeType: "neutral",
      icon: "CheckSquare",
      color: "primary",
    },
    {
      label: "Pending",
      value: pendingCount,
      change: "+0%",
      changeType: "neutral",
      icon: "Clock",
      color: "warning",
    },
    {
      label: "In Progress",
      value: inProgressCount,
      change: "+0%",
      changeType: "neutral",
      icon: "PlayCircle",
      color: "info",
    },
    {
      label: "Completed",
      value: completedCount,
      change: "+0%",
      changeType: "positive",
      icon: "CheckCircle2",
      color: "success",
    },
    {
      label: "Overdue",
      value: overdueCount,
      change: "+0%",
      changeType: overdueCount > 0 ? "negative" : "neutral",
      icon: "AlertTriangle",
      color: "destructive",
    },
  ];

  const formattedTasks = tasksList.map((task) => {
    const checklistArray: ChecklistItem[] = Array.isArray(task.checklist)
      ? task.checklist
      : [];
    const totalChecklist = checklistArray.length;
    const completedChecklist = checklistArray.filter((c) =>
      Boolean(c.completed)
    ).length;
    const progressPercent =
      totalChecklist > 0
        ? Math.round((completedChecklist / totalChecklist) * 100)
        : task.status === "COMPLETED"
          ? 100
          : task.progress || 0;
    const dueDateObj = task.dueDate ? new Date(task.dueDate) : null;
    const isTaskOverdue = Boolean(
      dueDateObj &&
        dueDateObj < now &&
        task.status !== "COMPLETED" &&
        task.status !== "CANCELLED"
    );

    return {
      id: task.id,
      tenantId: task.tenantId,
      title: task.title,
      description: task.description || "",
      status:
        isTaskOverdue &&
        task.status !== "COMPLETED" &&
        task.status !== "CANCELLED"
          ? "OVERDUE"
          : task.status,
      priority: task.priority,
      dueDate: formatRelativeDate(task.dueDate, { fallback: "No due date" }),
      dueDateValue: dueDateObj ? dueDateObj.toISOString() : null,
      reminderDate: task.reminderDate
        ? new Date(task.reminderDate).toISOString()
        : null,
      assignedToId: task.assignedToId,
      createdById: task.createdById,
      relatedLeadId: task.relatedLeadId,
      relatedCustomerId: task.relatedCustomerId,
      relatedMeetingId: task.relatedMeetingId,
      relatedQuotationId: task.relatedQuotationId,
      relatedDealId: task.relatedDealId ?? null,
      projectId: task.projectId ?? null,
      project: task.project
        ? {
            id: task.project.id,
            name: task.project.name,
            status: task.project.status,
          }
        : null,
      tags: task.tags || [],
      checklist: checklistArray,
      attachments: Array.isArray(task.attachments) ? task.attachments : [],
      completedAt: task.completedAt
        ? new Date(task.completedAt).toISOString()
        : null,
      deletedAt: task.deletedAt
        ? new Date(task.deletedAt).toISOString()
        : null,
      createdAt: new Date(task.createdAt).toISOString(),
      updatedAt: new Date(task.updatedAt).toISOString(),
      assignedTo: task.assignedTo
        ? {
            id: task.assignedTo.id,
            name: task.assignedTo.name,
            email: task.assignedTo.email,
          }
        : null,
      createdBy: task.createdById
        ? { id: task.createdById, name: "Owner", email: "" }
        : null,
      relatedLead: task.relatedLead
        ? {
            id: task.relatedLead.id,
            name: task.relatedLead.name,
            company: task.relatedLead.company,
            email: task.relatedLead.email,
          }
        : null,
      relatedCustomer: task.relatedCustomer
        ? {
            id: task.relatedCustomer.id,
            name: task.relatedCustomer.name,
            company: task.relatedCustomer.company,
            email: task.relatedCustomer.email,
          }
        : null,
      relatedMeeting: task.relatedMeeting
        ? {
            id: task.relatedMeeting.id,
            name: task.relatedMeeting.title || task.relatedMeeting.name,
          }
        : null,
      relatedQuotation: task.relatedQuotation
        ? {
            id: task.relatedQuotation.id,
            name: task.relatedQuotation.quoteNumber || task.relatedQuotation.name,
            company:
              task.relatedQuotation.client || task.relatedQuotation.company,
            amount: Number(task.relatedQuotation.amount),
          }
        : null,
      isOverdue: isTaskOverdue,
      progress: progressPercent,
      subtaskCount: {
        total: totalChecklist,
        completed: completedChecklist,
      },
    };
  });

  return {
    stats: taskStats,
    dashboardStats: {
      total: totalCount,
      pending: pendingCount,
      inProgress: inProgressCount,
      completed: completedCount,
      overdue: overdueCount,
      blocked: blockedCount,
      dueToday: dueTodayCount,
      completionRate:
        totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
    },
    tasks: formattedTasks,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}
