import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { LeadType } from '@/shared/types/lead';
import { TaskType } from '@/shared/types/task';
import { CustomerType } from '@/shared/types/customer';
import { PipelineLeadType as DealType } from '@/shared/types/pipeline';
import { QuotationType } from '@/shared/types/quotation';

export type LeadViewMode = 'table';
export type DashboardTimeframe = '1m' | '6m' | '1y' | 'all';

const normalizeDashboardTimeframe = (value: unknown): DashboardTimeframe =>
  value === '1m' || value === '6m' || value === '1y' || value === 'all' ? value : '1m';

const getInitialLeadViewMode = (): LeadViewMode => {
  return 'table';
};

interface CRMState {
  // Entities
  leads: LeadType[];
  customers: CustomerType[];
  tasks: TaskType[];
  pipelineItems: DealType[];
  quotations: QuotationType[];
  notifications: Notification[];

  // UI State
  sidebarCollapsed: boolean;
  activeTimeframe: DashboardTimeframe;
  leadViewMode: LeadViewMode;

  // Actions
  setLeads: (leads: LeadType[]) => void;
  updateLead: (id: string, updates: Partial<LeadType>) => void;
  
  setTasks: (tasks: TaskType[]) => void;

  setPipelineItems: (items: DealType[]) => void;
  movePipelineItem: (dealId: string, newStatus: DealType['stage']) => void;

  setCustomers: (customers: CustomerType[]) => void;

  setQuotations: (quotations: QuotationType[]) => void;
  
  setSidebarCollapsed: (collapsed: boolean) => void;
  setActiveTimeframe: (timeframe: DashboardTimeframe) => void;
  setLeadViewMode: (mode?: string) => void;

  addNotification: (notification: Notification) => void;
  clearNotifications: () => void;
  markNotificationAsRead: (id: string) => void;
  reset: () => void;
}

interface Notification {
  id: string;
  title: string;
  description: string;
  type: 'info' | 'success' | 'warning' | 'error';
  timestamp: string;
  read: boolean;
}

export const useCRMStore = create<CRMState>()(
  persist(
    (set) => ({
      leads: [],
      customers: [],
      tasks: [],
      pipelineItems: [],
      quotations: [],
      notifications: [],
      sidebarCollapsed: false,
      activeTimeframe: '1m',
      leadViewMode: getInitialLeadViewMode(),

      setLeads: (leads) => set({ leads }),
      updateLead: (id, updates) => set((state) => ({
        leads: state.leads.map(lead => lead.id === id ? { ...lead, ...updates } : lead)
      })),

      setTasks: (tasks) => set({ tasks }),

      setPipelineItems: (pipelineItems) => set({ pipelineItems }),
      movePipelineItem: (dealId, newStatus) => set((state) => ({
        pipelineItems: state.pipelineItems.map((d) => (d.id === dealId ? { ...d, stage: newStatus } : d))
      })),

      setCustomers: (customers) => set({ customers }),

      setQuotations: (quotations) => set({ quotations }),

      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
      setActiveTimeframe: (timeframe) => set({ activeTimeframe: timeframe }),
      setLeadViewMode: () => {
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('leadViewMode', 'table');
          } catch {
            // Ignore storage quota/permission errors
          }
        }
        set({ leadViewMode: 'table' });
      },

      addNotification: (n) => set((state) => ({ notifications: [n, ...state.notifications] })),
      clearNotifications: () => set({ notifications: [] }),
      markNotificationAsRead: (id) => set((state) => ({
        notifications: state.notifications.map((n) => n.id === id ? { ...n, read: true } : n)
      })),
      reset: () => set({
        leads: [],
        customers: [],
        tasks: [],
        pipelineItems: [],
        quotations: [],
        notifications: [],
      }),
    }),
    {
      name: 'crm-storage',
      version: 6,
      migrate: (persistedState: unknown, _version: number) => {
        const state = persistedState as Partial<CRMState> | undefined;

        return {
          sidebarCollapsed: state?.sidebarCollapsed ?? false,
          activeTimeframe: normalizeDashboardTimeframe(state?.activeTimeframe),
          leadViewMode: 'table',
        };
      },
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        activeTimeframe: state.activeTimeframe,
        leadViewMode: state.leadViewMode,
      }),
    }
  )
);











