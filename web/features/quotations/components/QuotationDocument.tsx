import type { CSSProperties } from "react";
import { Globe, Mail, Phone } from "lucide-react";
import {
  deriveQuotationThemeTokens,
  quotationTokensToCssVars,
} from "@/shared/lib/quotation-theme";
import type { QuotationType } from "@/shared/types/quotation";
import {
  filterActiveScopeSections,
  formatQuotationMoney,
  normalizeQuotationStructure,
  quotationProjectTotals,
  scaled,
} from "@/shared/validations/quotation";
import {
  DocumentVerificationFooter,
  DocumentWatermark,
} from "@/shared/components/documents/DocumentSecurityElements";
import styles from "./quotation-document.module.css";

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

function parseDeliverables(description?: string | null): string[] {
  if (!description) return [];
  return description
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-•*]\s+/, ""))
    .filter(Boolean);
}

const MAX_TWO_COL_LINE_LENGTH = 60;
const MAX_TWO_COL_AVG_LENGTH = 48;

function shouldUseTwoColumnDeliverables(lines: string[]): boolean {
  if (lines.length < 2) return false;
  const maxLength = Math.max(...lines.map((line) => line.length));
  const avgLength =
    lines.reduce((sum, line) => sum + line.length, 0) / lines.length;
  return maxLength <= MAX_TWO_COL_LINE_LENGTH && avgLength <= MAX_TWO_COL_AVG_LENGTH;
}

function renderServiceDeliverables(description?: string | null) {
  const lines = parseDeliverables(description);
  if (lines.length === 0) return <span className={styles.serviceEmpty}>—</span>;
  if (lines.length === 1) {
    return <p className={styles.serviceSingleDesc}>{lines[0]}</p>;
  }
  const useGrid = shouldUseTwoColumnDeliverables(lines);
  return (
    <ul
      className={
        useGrid
          ? `${styles.deliverableList} ${styles.deliverableGrid}`
          : styles.deliverableList
      }
    >
      {lines.map((line, i) => (
        <li key={i} className={styles.deliverableItem}>
          <span className={styles.deliverableDot} aria-hidden="true" />
          <span>{line}</span>
        </li>
      ))}
    </ul>
  );
}

function renderServiceCards(
  services: Array<{ id?: string; name: string; description?: string | null }>
) {
  return (
    <div className={styles.serviceCards}>
      {services.map((service, idx) => (
        <div key={service.id || idx} className={styles.serviceCard}>
          <div className={styles.serviceCardHeader}>
            <div className={styles.serviceNameInner}>
              <span className={styles.serviceIndex} aria-hidden="true">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span className={styles.serviceName}>{service.name}</span>
            </div>
          </div>
          <div className={styles.serviceCardBody}>
            {renderServiceDeliverables(service.description)}
          </div>
        </div>
      ))}
    </div>
  );
}

export function QuotationDocument({ quotation }: { quotation: QuotationType }) {
  const normalized = normalizeQuotationStructure(quotation);
  const { projects, commonScope } = normalized;
  const isMultiProject = projects.length > 1;
  const activeScopeSections = filterActiveScopeSections(commonScope);
  const hasAdditionalScope = activeScopeSections.length > 0;

  const discount = Number(quotation.discount ?? 0) || 0;
  const tax = Number(quotation.tax ?? 0) || 0;
  const currency = quotation.currency || "INR";

  const { subtotal, total } = quotationProjectTotals(
    projects.map((p) => ({ id: p.id, amount: Number(p.amount) || 0 })),
    discount,
    tax
  );

  // Preserve historical quotation total if a legacy record had no itemized breakdown.
  const displayTotalPaise =
    total > BigInt(0) || projects.some((p) => Number(p.amount) > 0)
      ? total
      : scaled(quotation.amountValue ?? 0);

  const money = (paise: bigint) => formatQuotationMoney(paise, currency);
  const { branding } = quotation;
  const template = branding?.template ?? "modern";
  const showQuoteNumber = branding?.showQuoteNumber ?? true;
  const showLogo = branding?.showCompanyLogo ?? true;
  const showAddress = branding?.showCompanyAddress ?? true;
  const showGstin = branding?.showGSTIN ?? true;
  const showSignatory = branding?.showAuthorizedSignatory ?? false;
  const showGeneratedDate = branding?.showGeneratedDate ?? false;
  const showQrCode = branding?.showQrCode ?? true;
  const themeStyle = quotationTokensToCssVars(
    deriveQuotationThemeTokens(branding?.accent)
  ) as CSSProperties;

  const showBreakdown = discount > 0 || tax > 0;
  const singleProject = projects[0];
  const primaryHeading = isMultiProject
    ? quotation.projectTitle || quotation.dealName || quotation.quoteId || "Quotation"
    : singleProject?.name || quotation.projectTitle || quotation.dealName || quotation.quoteId || "Quotation";

  const leadDescription = isMultiProject
    ? quotation.projectDescription?.trim()
    : singleProject?.description?.trim() || quotation.projectDescription?.trim();

  return (
    <article
      className={styles.document}
      data-template={template}
      aria-label="Quotation document"
      style={themeStyle}
    >
      <DocumentWatermark logoUrl={branding?.logo} />
      {/* Brand header */}
      <header className={styles.header}>
        <div className={styles.brandBlock}>
          {showLogo && branding?.logo && (
            // Workspace branding may use the tenant's uploaded asset.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={branding.logo} alt={branding.name} className={styles.logo} />
          )}
          {(!showLogo || !branding?.logo) && branding?.name && (
            <p className={styles.brand}>{branding.name}</p>
          )}
          {showAddress && branding?.address && (
            <p className={styles.companyMeta}>{branding.address}</p>
          )}
          {showGstin && branding?.gstin && (
            <p className={styles.companyMeta}>GSTIN: {branding.gstin}</p>
          )}
        </div>
        <div className={styles.metaBlock}>
          <p className={styles.label}>Quotation</p>
          {showQuoteNumber && quotation.quoteId && (
            <p className={styles.metaNumber}>
              <strong>{quotation.quoteId}</strong>
            </p>
          )}
          {quotation.quotationDate && (
            <p className={styles.metaDate}>{dateLabel(quotation.quotationDate)}</p>
          )}
        </div>
      </header>

      {/* Section 01: Project Scope */}
      <section className={styles.heroSection}>
        <p className={styles.kicker}>01 / Project Scope</p>
        <h1 className={styles.title}>{primaryHeading}</h1>
        {quotation.validTillValue && (
          <p className={styles.validTill}>Valid until {dateLabel(quotation.validTillValue)}</p>
        )}
        {leadDescription && <p className={styles.description}>{leadDescription}</p>}
      </section>

      {/* Single-project layout: full-width service deliverable cards */}
      {!isMultiProject && singleProject && singleProject.services.length > 0 && (
        <section className={styles.servicesSection}>
          <div className={styles.servicesSectionBar}>
            <span>Services &amp; Deliverables</span>
            <span className={styles.servicesSectionCount}>
              {singleProject.services.length}{" "}
              {singleProject.services.length === 1 ? "module" : "modules"}
            </span>
          </div>
          {renderServiceCards(singleProject.services)}
        </section>
      )}

      {/* Multi-project layout: numbered project blocks with individual amounts */}
      {isMultiProject && (
        <div className={styles.projectsList}>
          {projects.map((project, index) => (
            <section key={project.id || index} className={styles.projectBlock}>
              <div className={styles.projectBlockHeader}>
                <h2 className={styles.projectBlockTitle}>
                  <span className={styles.projectNumber}>
                    {String(index + 1).padStart(2, "0")} /
                  </span>{" "}
                  {project.name}
                </h2>
                <p className={styles.projectBlockAmount}>
                  {money(scaled(project.amount))}
                </p>
              </div>
              {project.description?.trim() && (
                <p className={styles.projectBlockDesc}>{project.description.trim()}</p>
              )}
              {project.services.length > 0 &&
                renderServiceCards(project.services)}
            </section>
          ))}
        </div>
      )}

      {/* Total Project Investment */}
      <section className={styles.totalBox} aria-label="Total project investment">
        {showBreakdown && (
          <dl className={styles.breakdown}>
            <div>
              <dt>Subtotal</dt>
              <dd>{money(subtotal)}</dd>
            </div>
            {discount > 0 && (
              <div>
                <dt>Discount</dt>
                <dd>−{money(scaled(discount))}</dd>
              </div>
            )}
            {tax > 0 && (
              <div>
                <dt>GST / Tax</dt>
                <dd>{money(scaled(tax))}</dd>
              </div>
            )}
          </dl>
        )}
        <div className={styles.totalRow}>
          <span className={styles.totalLabel}>Total Project Investment</span>
          <strong className={styles.totalValue}>{money(displayTotalPaise)}</strong>
        </div>
      </section>

      {/* Section 02: Additional Scope / Common Scope (omitted completely when disabled/empty) */}
      {hasAdditionalScope && (
        <section className={styles.scopeSection} aria-label={isMultiProject ? "Common Scope" : "Additional Scope"}>
          <p className={styles.kicker}>
            {isMultiProject ? "02 / Common Scope" : "02 / Additional Scope"}
          </p>
          {isMultiProject && (
            <p className={styles.scopeSubtitle}>Applies to all included projects.</p>
          )}
          <div className={styles.scopeGroups}>
            {activeScopeSections.map((section, sIdx) => (
              <div key={section.id || sIdx} className={styles.scopeGroup}>
                <h3 className={styles.scopeGroupTitle}>{section.title}</h3>
                <dl className={styles.scopeList}>
                  {section.items.map((item, iIdx) => (
                    <div key={item.id || iIdx} className={styles.scopeRow}>
                      <dt className={styles.scopeItemTitle}>{item.title}</dt>
                      <dd className={styles.scopeItemDesc}>{item.description || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Optional authorized signatory block */}
      {showSignatory && (
        <section className={styles.signatorySection} aria-label="Authorized signatory">
          <div className={styles.signatoryBox}>
            <div className={styles.signatoryLine} />
            <p className={styles.signatoryLabel}>Authorized Signatory</p>
            {branding?.name && <p className={styles.signatoryOrg}>{branding.name}</p>}
          </div>
          <div className={styles.signatoryBox}>
            <div className={styles.signatoryLine} />
            <p className={styles.signatoryLabel}>Client Acceptance</p>
            <p className={styles.signatoryOrg}>{quotation.client}</p>
          </div>
        </section>
      )}

      {/* Minimal footer with approved business contact details */}
      {(branding?.website || branding?.phone || branding?.email || showGeneratedDate) && (
        <footer className={styles.footer}>
          {branding?.website && (
            <span className={styles.footerItem}>
              <Globe className={styles.footerIcon} aria-hidden="true" />
              <span>{branding.website}</span>
            </span>
          )}
          {branding?.phone && (
            <span className={`${styles.footerItem} ${styles.footerPhone}`}>
              <Phone className={styles.footerIcon} aria-hidden="true" />
              <span>{branding.phone}</span>
            </span>
          )}
          {branding?.email && (
            <span className={styles.footerItem}>
              <Mail className={styles.footerIcon} aria-hidden="true" />
              <span>{branding.email}</span>
            </span>
          )}
          {showGeneratedDate && (
            <span className={styles.footerGenerated}>
              Generated {dateLabel(new Date().toISOString())}
            </span>
          )}
        </footer>
      )}

      {showQrCode && (
        <DocumentVerificationFooter
          qrDataUrl={quotation.verificationQrUrl}
          documentNumber={quotation.quoteId}
          revisionNumber={quotation.revisionNumber}
        />
      )}
    </article>
  );
}
