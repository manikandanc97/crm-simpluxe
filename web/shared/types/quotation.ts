import { MetricCardType } from "./common";

export interface QuotationItemType {
  id?: string;
  name: string;
  description?: string;
  quantity?: number;
  unit?: string;
  price?: number;
  rate?: number;
  unitPrice?: number;
  discount?: number;
  taxRate?: number;
  total?: number;
  [key: string]: unknown;
}

export interface QuotationServiceItem {
  id: string;
  name: string;
  description?: string;
}

export interface QuotationProjectItem {
  id: string;
  name: string;
  description?: string;
  amount: number;
  services: QuotationServiceItem[];
  dealId?: string | null;
  dealStage?: "PROPOSAL" | "NEGOTIATION" | "WON" | "LOST" | string | null;
  allocatedDiscount?: number;
  allocatedTax?: number;
  finalAmount?: number;
}

export interface QuotationScopeItem {
  id: string;
  title: string;
  description?: string;
}

export interface QuotationScopeSection {
  id: string;
  title: string;
  items: QuotationScopeItem[];
}

export interface QuotationCommonScope {
  enabled: boolean;
  sections: QuotationScopeSection[];
}

export interface QuotationStructuredPayload {
  version: 2;
  projects: QuotationProjectItem[];
  commonScope?: QuotationCommonScope;
}

export interface QuotationType {
  id: string;
  quoteId?: string;
  quoteNumber?: string;
  customerId?: string | null;
  dealId?: string | null;
  client: string;
  projectTitle?: string;
  projectDescription?: string;
  dealName?: string;
  dealStage?: "PROPOSAL" | "NEGOTIATION" | "WON" | "LOST" | string;
  customerEmail?: string;
  customerPhone?: string | null;
  industry?: string | null;
  customerCompany?: string;
  quotationDate?: string;
  currency?: string;
  branding?: {
    name: string;
    logo?: string | null;
    accent?: string | null;
    website?: string;
    email?: string;
    phone?: string;
    address?: string;
    gstin?: string;
    filenamePrefix: string;
    template?: "modern" | "classic" | "compact";
    showQuoteNumber?: boolean;
    showCompanyLogo?: boolean;
    showCompanyAddress?: boolean;
    showGSTIN?: boolean;
    showAuthorizedSignatory?: boolean;
    showPageNumber?: boolean;
    showGeneratedDate?: boolean;
    showQrCode?: boolean;
  };
  amount: string;
  amountValue: number;
  status: "DRAFT" | "SENT" | "ACCEPTED" | "REJECTED" | "EXPIRED" | string;
  validTill: string;
  validTillValue: string | null;
  leadId?: string | null;
  leadName?: string;
  leadDetails?: {
    name: string;
    email: string;
    phone: string | null;
    company: string;
  };
  isSigned?: boolean;
  notes?: string | null;
  items?: QuotationItemType[] | QuotationStructuredPayload | null;
  projects?: QuotationProjectItem[];
  commonScope?: QuotationCommonScope;
  tax?: number;
  discount?: number;
  lastActivity?: string;
  revisionNumber?: number;
  issuedAt?: string | null;
  verificationQrUrl?: string | null;
  integrityHash?: string | null;
}

export interface QuotationsDataType {
  stats: MetricCardType[];
  quotations: QuotationType[];
}
