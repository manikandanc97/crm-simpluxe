import { formatCurrency, toNumber } from "@/lib/server/crm/formatters";
import { deriveQuotationThemeTokens } from "@/shared/lib/quotation-theme";

export interface InvoicePdfData {
  invoiceNumber: string;
  invoiceDate: string | Date;
  dueDate?: string | Date | null;
  status: string;
  currency: string;
  paymentTerms?: string | null;

  companyName: string;
  companyAddress?: string | null;
  companyCity?: string | null;
  companyState?: string | null;
  companyPostalCode?: string | null;
  companyCountry?: string | null;
  companyGstin?: string | null;
  companyPan?: string | null;
  companyLogo?: string | null;
  accentColor?: string | null;
  projectName?: string | null;
  bankName?: string | null;
  accountNumber?: string | null;
  ifscCode?: string | null;
  accountHolderName?: string | null;
  upiId?: string | null;

  customerName?: string | null;
  customerCompany?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  customerAddress?: string | null;
  customerCity?: string | null;
  customerState?: string | null;
  customerPostalCode?: string | null;
  customerGstin?: string | null;
  customerPan?: string | null;

  items: Array<{
    name: string;
    description?: string | null;
    quantity: number;
    unit?: string | null;
    unitPrice: number;
    discountAmount?: number;
    taxRate?: number;
    taxAmount?: number;
    lineTotal: number;
  }>;

  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  otherTaxAmount: number;
  roundOff: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;

  notes?: string | null;
  termsAndConditions?: string | null;
}

function escapeHtml(str: unknown): string {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatDate(value: string | Date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function generateInvoiceHtml(data: InvoicePdfData): string {
  const curr = data.currency || "INR";
  const tokens = deriveQuotationThemeTokens(data.accentColor);
  const invDateStr = formatDate(data.invoiceDate);
  const dueDateStr = data.dueDate ? formatDate(data.dueDate) : null;

  const primaryClient = data.customerCompany || data.customerName || "";
  const secondaryAttn =
    data.customerCompany &&
    data.customerName &&
    data.customerName !== data.customerCompany
      ? data.customerName
      : null;

  const billingAddressLine = [
    data.customerAddress,
    data.customerCity,
    data.customerState,
    data.customerPostalCode,
  ]
    .filter(Boolean)
    .join(", ");

  const showQtyRate = data.items.some((it) => Number(it.quantity ?? 1) !== 1);
  const showTaxCol = data.items.some((it) => Number(it.taxRate ?? 0) > 0);
  const hasTax =
    data.cgstAmount > 0 ||
    data.sgstAmount > 0 ||
    data.igstAmount > 0 ||
    data.otherTaxAmount > 0;
  const hasBreakdown = data.discountAmount > 0 || hasTax || data.roundOff !== 0;

  const itemsRows = data.items
    .map((it) => {
      const qty = toNumber(it.quantity);
      const rate = toNumber(it.unitPrice);
      const lineTotal = toNumber(it.lineTotal);
      return `
      <tr>
        <td class="service-name">${escapeHtml(it.name)}</td>
        <td class="service-desc">${escapeHtml(it.description?.trim() || "—")}</td>
        ${
          showQtyRate
            ? `<td class="num">${qty}${it.unit && it.unit !== "unit" ? ` ${escapeHtml(it.unit)}` : ""}</td>
               <td class="num">${escapeHtml(formatCurrency(rate, curr))}</td>`
            : ""
        }
        ${showTaxCol ? `<td class="num">${it.taxRate ? `${it.taxRate}%` : "—"}</td>` : ""}
        <td class="num amount">${escapeHtml(formatCurrency(lineTotal, curr))}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Invoice-${escapeHtml(data.invoiceNumber)}.pdf</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; background: #f3f4f6; font-family: "Geist", -apple-system, BlinkMacSystemFont, sans-serif; color: #111827; font-size: 9.5pt; line-height: 1.55; }
    .no-print { max-width: 210mm; margin: 0 auto 12px; display: flex; justify-content: flex-end; }
    .print-btn { background: ${tokens.accent}; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; font-size: 12px; cursor: pointer; }
    .document { width: min(100%, 210mm); margin: 0 auto; padding: 15mm; background: #fff; box-shadow: 0 1px 4px rgba(17, 24, 39, 0.08); }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding-bottom: 14px; border-bottom: 2px solid ${tokens.accent}; break-inside: avoid; }
    .logo { max-width: 48mm; max-height: 13mm; object-fit: contain; display: block; }
    .brand { font-size: 14pt; font-weight: 700; letter-spacing: -0.02em; margin: 0; color: #111827; }
    .company-meta { font-size: 8pt; color: #4b5563; margin: 3px 0 0; max-width: 85mm; }
    .meta { text-align: right; flex-shrink: 0; }
    .label { color: ${tokens.accentText}; font-size: 9pt; font-weight: 700; letter-spacing: 0.04em; margin: 0 0 2px; }
    .meta-num { font-size: 11pt; font-weight: 700; margin: 0; color: #111827; }
    .meta-date { font-size: 8.5pt; color: #4b5563; margin: 2px 0 0; }
    .hero { margin: 20px 0 18px; break-inside: avoid; }
    .kicker { font-size: 8pt; font-weight: 700; letter-spacing: 0.08em; color: ${tokens.accentText}; margin: 0 0 5px; }
    .title { font-size: 20pt; font-weight: 700; line-height: 1.18; letter-spacing: -0.02em; margin: 0 0 5px; color: #111827; }
    .prepared { font-size: 10pt; margin: 0; color: #111827; }
    .sub { font-size: 8.5pt; color: #4b5563; margin: 2px 0 0; }
    .table-wrap { border: 1px solid ${tokens.accentBorder}; border-radius: 6px; overflow: hidden; margin-top: 8px; }
    table { width: 100%; border-collapse: collapse; }
    thead { display: table-header-group; background: ${tokens.accentSoft}; }
    th { padding: 8px 10px; text-align: left; font-size: 8.5pt; font-weight: 700; letter-spacing: 0.04em; color: #111827; border-bottom: 1px solid ${tokens.accentBorder}; }
    th.num, td.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    tbody tr { break-inside: avoid; }
    tbody tr:nth-child(even) { background: ${tokens.rowAlt}; }
    td { padding: 8px 10px; vertical-align: top; border-bottom: 1px solid #e5e7eb; }
    tbody tr:last-child td { border-bottom: none; }
    .service-name { font-weight: 600; color: #111827; width: 28%; }
    .service-desc { white-space: pre-wrap; color: #4b5563; }
    .amount { font-weight: 600; color: #111827; }
    .total-box { margin-top: 20px; padding: 14px 18px; border-radius: 6px; background: ${tokens.totalBg}; color: ${tokens.totalInk}; break-inside: avoid; }
    .breakdown { margin: 0 0 10px; padding-bottom: 8px; border-bottom: 1px solid ${tokens.totalDivider}; font-size: 9pt; }
    .breakdown-paid { margin: 10px 0 0; padding-top: 8px; border-top: 1px solid ${tokens.totalDivider}; font-size: 9pt; }
    .row { display: flex; justify-content: space-between; gap: 12px; padding: 2px 0; font-variant-numeric: tabular-nums; }
    .total-row { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; }
    .total-label { font-size: 9pt; font-weight: 700; letter-spacing: 0.04em; }
    .total-val { font-size: 16pt; font-weight: 700; font-variant-numeric: tabular-nums; }
    @media print {
      body { padding: 0; background: #fff; }
      .no-print { display: none !important; }
      .document { width: 100%; margin: 0; padding: 0; box-shadow: none; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="no-print"><button class="print-btn" onclick="window.print()">Print / Save PDF</button></div>
  <article class="document">
    <header class="header">
      <div>
        ${data.companyLogo ? `<img src="${escapeHtml(data.companyLogo)}" alt="${escapeHtml(data.companyName)}" class="logo" />` : `<p class="brand">${escapeHtml(data.companyName)}</p>`}
        ${data.companyAddress ? `<p class="company-meta">${escapeHtml(data.companyAddress)}</p>` : ""}
        ${data.companyGstin ? `<p class="company-meta">GSTIN: ${escapeHtml(data.companyGstin)}</p>` : ""}
      </div>
      <div class="meta">
        <p class="label">Invoice</p>
        <p class="meta-num">${escapeHtml(data.invoiceNumber)}</p>
        <p class="meta-date">${escapeHtml(invDateStr)}</p>
        ${dueDateStr ? `<p class="meta-date">Due ${escapeHtml(dueDateStr)}</p>` : ""}
      </div>
    </header>
    <section class="hero">
      <p class="kicker">Billed To</p>
      ${
        data.projectName
          ? `<h1 class="title">${escapeHtml(data.projectName)}</h1>${primaryClient ? `<p class="prepared"><strong>${escapeHtml(primaryClient)}</strong></p>` : ""}`
          : primaryClient
            ? `<h1 class="title">${escapeHtml(primaryClient)}</h1>`
            : ""
      }
      ${secondaryAttn ? `<p class="sub">Attn: ${escapeHtml(secondaryAttn)}</p>` : ""}
      ${data.customerEmail ? `<p class="sub">${escapeHtml(data.customerEmail)}</p>` : ""}
      ${billingAddressLine ? `<p class="sub">${escapeHtml(billingAddressLine)}</p>` : ""}
      ${data.customerGstin ? `<p class="sub">GSTIN: ${escapeHtml(data.customerGstin)}</p>` : ""}
    </section>
    ${
      data.items.length > 0
        ? `<section class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Description</th>
                  ${showQtyRate ? `<th class="num">Qty</th><th class="num">Rate</th>` : ""}
                  ${showTaxCol ? `<th class="num">Tax</th>` : ""}
                  <th class="num">Amount</th>
                </tr>
              </thead>
              <tbody>${itemsRows}</tbody>
            </table>
          </section>`
        : ""
    }
    <section class="total-box">
      ${
        hasBreakdown
          ? `<div class="breakdown">
              <div class="row"><span>Subtotal</span><span>${escapeHtml(formatCurrency(toNumber(data.subtotal), curr))}</span></div>
              ${data.discountAmount > 0 ? `<div class="row"><span>Discount</span><span>−${escapeHtml(formatCurrency(toNumber(data.discountAmount), curr))}</span></div>` : ""}
              ${data.cgstAmount > 0 ? `<div class="row"><span>CGST</span><span>${escapeHtml(formatCurrency(toNumber(data.cgstAmount), curr))}</span></div>` : ""}
              ${data.sgstAmount > 0 ? `<div class="row"><span>SGST</span><span>${escapeHtml(formatCurrency(toNumber(data.sgstAmount), curr))}</span></div>` : ""}
              ${data.igstAmount > 0 ? `<div class="row"><span>IGST</span><span>${escapeHtml(formatCurrency(toNumber(data.igstAmount), curr))}</span></div>` : ""}
              ${data.otherTaxAmount > 0 ? `<div class="row"><span>Tax</span><span>${escapeHtml(formatCurrency(toNumber(data.otherTaxAmount), curr))}</span></div>` : ""}
              ${data.roundOff !== 0 ? `<div class="row"><span>Round Off</span><span>${data.roundOff > 0 ? "+" : ""}${escapeHtml(formatCurrency(toNumber(data.roundOff), curr))}</span></div>` : ""}
            </div>`
          : ""
      }
      <div class="total-row">
        <span class="total-label">Total Invoice Amount</span>
        <strong class="total-val">${escapeHtml(formatCurrency(toNumber(data.totalAmount), curr))}</strong>
      </div>
      ${
        data.paidAmount > 0
          ? `<div class="breakdown-paid">
              <div class="row"><span>Amount Received</span><span>${escapeHtml(formatCurrency(toNumber(data.paidAmount), curr))}</span></div>
              <div class="row"><span><strong>Balance Due</strong></span><span><strong>${escapeHtml(formatCurrency(toNumber(data.balanceAmount), curr))}</strong></span></div>
            </div>`
          : ""
      }
    </section>
  </article>
</body>
</html>`;
}
