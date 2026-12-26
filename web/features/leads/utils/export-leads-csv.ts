import { toast } from "sonner";
import type { ContactItem } from "@/features/leads/hooks/use-leads-data";
import { escapeCsvValue } from "@/shared/utils/download";

const CSV_HEADERS = [
  "ID",
  "Full Name",
  "Type",
  "Company",
  "Phone",
  "Email",
  "Source",
  "Status",
  "Service Required",
  "Estimated Budget",
  "Next Follow-up",
  "Created At",
];

export function exportLeadsToCsv(contacts: ContactItem[]): void {
  if (contacts.length === 0) {
    toast.error("No contacts available to export.");
    return;
  }

  const rows = contacts.map((c) => [
    escapeCsvValue(c.id),
    escapeCsvValue(c.name || ""),
    escapeCsvValue(c.type),
    escapeCsvValue(c.company || ""),
    escapeCsvValue(c.phone || ""),
    escapeCsvValue(c.email || ""),
    escapeCsvValue(c.type === "Lead" ? c.raw.source || "" : ""),
    escapeCsvValue(c.status || c.stage || ""),
    escapeCsvValue(c.type === "Lead" ? c.raw.serviceRequired || "" : ""),
    escapeCsvValue(c.valueAmount || c.revenueValue || 0),
    escapeCsvValue(c.type === "Lead" ? c.raw.followUpAt || "" : ""),
    escapeCsvValue(c.createdAt || ""),
  ]);

  const csvContent = [CSV_HEADERS.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `crm_simpluxe_leads_${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  toast.success("Leads exported successfully.");
}
