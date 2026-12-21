export interface ApiNotification {
  id: string;
  title: string;
  description: string;
  time: string;
  type: "lead" | "task" | "quote" | "system" | "lead_assigned" | "task_due" | "task_completed" | "customer_added" | "invoice_paid" | "meeting_reminder" | "employee_added";
  read: boolean;
}

export interface NotificationsDataType {
  notifications: ApiNotification[];
}

export interface HotLead {
  id: string;
  name: string;
  company: string;
  value: string;
  score: number;
  status: string;
}

export interface HotLeadsDataType {
  leads: HotLead[];
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  sales: number;
  target: number;
  revenue: string;
  }

export interface TeamPerformanceDataType {
  team: TeamMember[];
}











