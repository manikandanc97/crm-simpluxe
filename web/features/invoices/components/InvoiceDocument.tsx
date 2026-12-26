import type { CSSProperties } from "react";
import {
  deriveQuotationThemeTokens,
  quotationTokensToCssVars,
} from "@/shared/lib/quotation-theme";
import type { InvoiceItemType, InvoiceType } from "@/shared/types/invoice";
import {
  DocumentVerificationFooter,
  DocumentWatermark,
} from "@/shared/components/documents/DocumentSecurityElements";
import styles from "./invoice-document.module.css";

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

function moneyLabel(amount: number, currency = "INR") {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasPaise = Math.abs(Math.round(safe * 100) % 100) !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(safe);
}

interface InvoiceDocumentProps {
  invoice: InvoiceType;
  /** When embedded inside a modal dialog, removes outer page margin and shadow. */
  embedded?: boolean;
}

export function InvoiceDocument({ invoice, embedded = false }: InvoiceDocumentProps) {
  const currency = invoice.currency || "INR";
  const branding = invoice.branding;
  const template = branding?.template ?? "modern";
  const showLogo = branding?.showCompanyLogo ?? true;
  const showAddress = branding?.showCompanyAddress ?? true;
  const showGstin = branding?.showGSTIN ?? true;
  const themeStyle = quotationTokensToCssVars(
    deriveQuotationThemeTokens(branding?.accent)
  ) as CSSProperties;

  const customerCompany =
    invoice.company?.name || invoice.customer?.company || null;
  const customerName = invoice.customer?.name || null;
  const primaryClient = customerCompany || customerName || null;
  const secondaryAttn =
    customerCompany && customerName && customerName !== customerCompany
      ? customerName
      : null;

  const billingAddr =
    invoice.customerBillingAddress &&
    typeof invoice.customerBillingAddress === "object" &&
    !Array.isArray(invoice.customerBillingAddress)
      ? (invoice.customerBillingAddress as Record<string, string | undefined>)
      : null;

  const billingAddressLine = [
    billingAddr?.address,
    billingAddr?.city,
    billingAddr?.state,
    billingAddr?.postalCode,
  ]
    .filter(Boolean)
    .join(", ");

  const billingGstin = billingAddr?.gstin || null;
  const billingEmail = invoice.customer?.email || billingAddr?.email || null;
  const projectName = invoice.project?.name || null;

  const items: InvoiceItemType[] = invoice.items ?? [];
  const showQtyRate = items.some((it) => Number(it.quantity ?? 1) !== 1);
  const showTaxCol = items.some((it) => Number(it.taxRate ?? 0) > 0);

  const subtotal = Number(invoice.subtotal ?? 0);
  const discount = Number(invoice.discountAmount ?? 0);
  const cgst = Number(invoice.cgstAmount ?? 0);
  const sgst = Number(invoice.sgstAmount ?? 0);
  const igst = Number(invoice.igstAmount ?? 0);
  const otherTax = Number(invoice.otherTaxAmount ?? 0);
  const roundOff = Number(invoice.roundOff ?? 0);
  const totalAmount = Number(invoice.totalAmount ?? invoice.amount ?? 0);
  const paidAmount = Number(invoice.paidAmount ?? 0);
  const balanceAmount = Number(invoice.balanceAmount ?? 0);

  const hasTax = cgst > 0 || sgst > 0 || igst > 0 || otherTax > 0;
  const hasBreakdown = discount > 0 || hasTax || roundOff !== 0;

  return (
    <article
      className={`${styles.document} ${embedded ? styles.documentEmbedded : ""}`}
      data-template={template}
      aria-label="Invoice document"
      style={themeStyle}
    >
      <DocumentWatermark logoUrl={branding?.logo} />

      {/* Brand Header */}
      <header className={styles.header}>
        <div className={styles.brandBlock}>
          {showLogo && branding?.logo ? (
            // Workspace branding may use the tenant's uploaded asset.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.logo}
              alt={branding.name || "Simpluxe"}
              className={styles.logo}
            />
          ) : (
            <p className={styles.brand}>{branding?.name || "Simpluxe"}</p>
          )}
          {showAddress && branding?.address && (
            <p className={styles.companyMeta}>{branding.address}</p>
          )}
          {showGstin && branding?.gstin && (
            <p className={styles.companyMeta}>GSTIN: {branding.gstin}</p>
          )}
        </div>

        <div className={styles.metaBlock}>
          <p className={styles.label}>{hasTax ? "Tax Invoice" : "Invoice"}</p>
          {invoice.invoiceNumber && (
            <p className={styles.metaNumber}>{invoice.invoiceNumber}</p>
          )}
          {invoice.invoiceDate && (
            <p className={styles.metaDate}>{dateLabel(invoice.invoiceDate)}</p>
          )}
          {invoice.dueDate && (
            <p className={styles.metaDate}>Due {dateLabel(invoice.dueDate)}</p>
          )}
        </div>
      </header>

      {/* Customer & Project Hero */}
      <section className={styles.heroSection}>
        <p className={styles.kicker}>Billed To</p>
        {primaryClient && <h1 className={styles.title}>{primaryClient}</h1>}
        {projectName && (
          <p className={styles.preparedFor}>
            Project: <strong>{projectName}</strong>
          </p>
        )}
        {secondaryAttn && (
          <p className={styles.metaLine}>Attn: {secondaryAttn}</p>
        )}
        {billingEmail && <p className={styles.metaLine}>{billingEmail}</p>}
        {billingAddressLine && (
          <p className={styles.metaLine}>{billingAddressLine}</p>
        )}
        {billingGstin && (
          <p className={styles.metaLine}>GSTIN: {billingGstin}</p>
        )}
      </section>

      {/* Full-Width Services Table */}
      {items.length > 0 && (
        <section className={styles.servicesSection} aria-label="Line items">
          <table className={styles.servicesTable}>
            <thead>
              <tr>
                <th scope="col" style={{ width: showQtyRate || showTaxCol ? "24%" : "26%" }}>
                  Service
                </th>
                <th scope="col">Description</th>
                {showQtyRate && (
                  <>
                    <th scope="col" className={styles.numHeader} style={{ width: "10%" }}>
                      Qty
                    </th>
                    <th scope="col" className={styles.numHeader} style={{ width: "14%" }}>
                      Rate
                    </th>
                  </>
                )}
                {showTaxCol && (
                  <th scope="col" className={styles.numHeader} style={{ width: "9%" }}>
                    Tax
                  </th>
                )}
                <th scope="col" className={styles.numHeader} style={{ width: "18%" }}>
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => {
                const qty = Number(item.quantity ?? 1);
                const rate = Number(item.unitPrice ?? 0);
                const lineAmount =
                  item.lineTotal !== undefined && item.lineTotal !== null
                    ? Number(item.lineTotal)
                    : qty * rate;
                return (
                  <tr key={item.id || idx}>
                    <td className={styles.serviceName}>{item.name}</td>
                    <td className={styles.serviceDesc}>
                      {item.description?.trim() || "—"}
                    </td>
                    {showQtyRate && (
                      <>
                        <td className={styles.numCell}>
                          {qty}
                          {item.unit && item.unit !== "unit" ? ` ${item.unit}` : ""}
                        </td>
                        <td className={styles.numCell}>
                          {moneyLabel(rate, currency)}
                        </td>
                      </>
                    )}
                    {showTaxCol && (
                      <td className={styles.numCell}>
                        {Number(item.taxRate ?? 0) > 0 ? `${item.taxRate}%` : "—"}
                      </td>
                    )}
                    <td className={styles.amountCell}>
                      {moneyLabel(lineAmount, currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* Full-Width Brand-Color Total Box */}
      <section className={styles.totalBox} aria-label="Invoice summary">
        {hasBreakdown && (
          <dl className={styles.breakdown}>
            <div className={styles.breakdownRow}>
              <dt>Subtotal</dt>
              <dd>{moneyLabel(subtotal, currency)}</dd>
            </div>
            {discount > 0 && (
              <div className={styles.breakdownRow}>
                <dt>Discount</dt>
                <dd>−{moneyLabel(discount, currency)}</dd>
              </div>
            )}
            {cgst > 0 && (
              <div className={styles.breakdownRow}>
                <dt>CGST</dt>
                <dd>{moneyLabel(cgst, currency)}</dd>
              </div>
            )}
            {sgst > 0 && (
              <div className={styles.breakdownRow}>
                <dt>SGST</dt>
                <dd>{moneyLabel(sgst, currency)}</dd>
              </div>
            )}
            {igst > 0 && (
              <div className={styles.breakdownRow}>
                <dt>IGST</dt>
                <dd>{moneyLabel(igst, currency)}</dd>
              </div>
            )}
            {otherTax > 0 && (
              <div className={styles.breakdownRow}>
                <dt>Tax</dt>
                <dd>{moneyLabel(otherTax, currency)}</dd>
              </div>
            )}
            {roundOff !== 0 && (
              <div className={styles.breakdownRow}>
                <dt>Round Off</dt>
                <dd>
                  {roundOff > 0 ? "+" : ""}
                  {moneyLabel(roundOff, currency)}
                </dd>
              </div>
            )}
          </dl>
        )}

        <div className={styles.totalRow}>
          <span className={styles.totalLabel}>Total Invoice Amount</span>
          <strong className={styles.totalValue}>
            {moneyLabel(totalAmount, currency)}
          </strong>
        </div>

        {paidAmount > 0 && (
          <dl className={styles.paymentLedger}>
            <div className={styles.breakdownRow}>
              <dt>Amount Received</dt>
              <dd>{moneyLabel(paidAmount, currency)}</dd>
            </div>
            <div className={styles.balanceRow}>
              <dt>Balance Due</dt>
              <dd>{moneyLabel(balanceAmount, currency)}</dd>
            </div>
          </dl>
        )}
      </section>

      {invoice.notes && (
        <section className={styles.notesSection} aria-label="Notes">
          <p className={styles.kicker}>Notes</p>
          <p className={styles.notesText}>{invoice.notes}</p>
        </section>
      )}

      <DocumentVerificationFooter
        qrDataUrl={invoice.verificationQrUrl}
        documentNumber={invoice.invoiceNumber}
      />
    </article>
  );
}
