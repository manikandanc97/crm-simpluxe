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
import styles from "@/features/quotations/components/quotation-document.module.css";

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
  // Show Qty/Unit/Rate only when the billing structure actually uses multi-unit quantities.
  const showQtyRate = items.some((it) => Number(it.quantity ?? 1) !== 1);
  // Show Tax column only when any line item carries a non-zero tax rate.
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
      className={styles.document}
      data-template={template}
      aria-label="Invoice document"
      style={{
        ...themeStyle,
        ...(embedded
          ? {
              margin: "0 auto",
              width: "100%",
              boxShadow: "none",
              padding: "0.25rem 0",
            }
          : {}),
      }}
    >
      <DocumentWatermark logoUrl={branding?.logo} />
      {/* Brand Header — matches QuotationDocument exactly */}
      <header className={styles.header}>
        <div className={styles.brandBlock}>
          {showLogo && branding?.logo && (
            // Workspace branding may use the tenant's uploaded asset.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={branding.logo}
              alt={branding.name || "Simpluxe"}
              className={styles.logo}
            />
          )}
          {(!showLogo || !branding?.logo) && (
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
          <p className={styles.label}>Invoice</p>
          {invoice.invoiceNumber && (
            <p className={styles.metaNumber}>
              <strong>{invoice.invoiceNumber}</strong>
            </p>
          )}
          {invoice.invoiceDate && (
            <p className={styles.metaDate}>{dateLabel(invoice.invoiceDate)}</p>
          )}
          {invoice.dueDate && (
            <p className={styles.metaDate}>Due {dateLabel(invoice.dueDate)}</p>
          )}
        </div>
      </header>

      {/* Customer & Project Information */}
      <section className={styles.heroSection}>
        <p className={styles.kicker}>Billed To</p>
        {projectName ? (
          <>
            <h1 className={styles.title}>{projectName}</h1>
            {primaryClient && (
              <p className={styles.preparedFor}>
                <strong>{primaryClient}</strong>
              </p>
            )}
          </>
        ) : (
          primaryClient && <h1 className={styles.title}>{primaryClient}</h1>
        )}
        {secondaryAttn && (
          <p className={styles.validTill}>Attn: {secondaryAttn}</p>
        )}
        {billingEmail && <p className={styles.validTill}>{billingEmail}</p>}
        {billingAddressLine && (
          <p className={styles.validTill}>{billingAddressLine}</p>
        )}
        {billingGstin && (
          <p className={styles.validTill}>GSTIN: {billingGstin}</p>
        )}
      </section>

      {/* Services Table — minimal columns, shows Qty/Rate/Tax only when needed */}
      {items.length > 0 && (
        <section className={styles.servicesSection}>
          <div className={styles.servicesTableWrap}>
            <table className={styles.servicesTable}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: showQtyRate || showTaxCol ? "28%" : "28%" }}>
                    Service
                  </th>
                  <th scope="col">Description</th>
                  {showQtyRate && (
                    <>
                      <th scope="col" style={{ width: "10%", textAlign: "right" }}>
                        Qty
                      </th>
                      <th scope="col" style={{ width: "14%", textAlign: "right" }}>
                        Rate
                      </th>
                    </>
                  )}
                  {showTaxCol && (
                    <th scope="col" style={{ width: "9%", textAlign: "right" }}>
                      Tax
                    </th>
                  )}
                  <th scope="col" style={{ width: "17%", textAlign: "right" }}>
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
                          <td
                            style={{
                              textAlign: "right",
                              whiteSpace: "nowrap",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {qty}
                            {item.unit && item.unit !== "unit" ? ` ${item.unit}` : ""}
                          </td>
                          <td
                            style={{
                              textAlign: "right",
                              whiteSpace: "nowrap",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {moneyLabel(rate, currency)}
                          </td>
                        </>
                      )}
                      {showTaxCol && (
                        <td
                          style={{
                            textAlign: "right",
                            whiteSpace: "nowrap",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {Number(item.taxRate ?? 0) > 0 ? `${item.taxRate}%` : "—"}
                        </td>
                      )}
                      <td
                        style={{
                          textAlign: "right",
                          whiteSpace: "nowrap",
                          fontWeight: 600,
                          fontVariantNumeric: "tabular-nums",
                          color: "var(--quotation-ink)",
                        }}
                      >
                        {moneyLabel(lineAmount, currency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Financial Summary — matches Quotation totalBox */}
      <section className={styles.totalBox} aria-label="Invoice summary">
        {(hasBreakdown || paidAmount > 0) && (
          <dl className={styles.breakdown}>
            {hasBreakdown && (
              <div>
                <dt>Subtotal</dt>
                <dd>{moneyLabel(subtotal, currency)}</dd>
              </div>
            )}
            {discount > 0 && (
              <div>
                <dt>Discount</dt>
                <dd>−{moneyLabel(discount, currency)}</dd>
              </div>
            )}
            {cgst > 0 && (
              <div>
                <dt>CGST</dt>
                <dd>{moneyLabel(cgst, currency)}</dd>
              </div>
            )}
            {sgst > 0 && (
              <div>
                <dt>SGST</dt>
                <dd>{moneyLabel(sgst, currency)}</dd>
              </div>
            )}
            {igst > 0 && (
              <div>
                <dt>IGST</dt>
                <dd>{moneyLabel(igst, currency)}</dd>
              </div>
            )}
            {otherTax > 0 && (
              <div>
                <dt>Tax</dt>
                <dd>{moneyLabel(otherTax, currency)}</dd>
              </div>
            )}
            {roundOff !== 0 && (
              <div>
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
          <dl
            className={styles.breakdown}
            style={{
              marginTop: "0.65rem",
              marginBottom: 0,
              paddingTop: "0.55rem",
              paddingBottom: 0,
              borderTop: "1px solid var(--quotation-total-divider)",
              borderBottom: "none",
            }}
          >
            <div>
              <dt>Amount Received</dt>
              <dd>{moneyLabel(paidAmount, currency)}</dd>
            </div>
            <div>
              <dt>
                <strong>Balance Due</strong>
              </dt>
              <dd>
                <strong>{moneyLabel(balanceAmount, currency)}</strong>
              </dd>
            </div>
          </dl>
        )}
      </section>

      <DocumentVerificationFooter
        qrDataUrl={invoice.verificationQrUrl}
        documentNumber={invoice.invoiceNumber}
      />
    </article>
  );
}
