import styles from "@/features/quotations/components/quotation-document.module.css";

/**
 * Subtle, centered brand logo watermark behind document content.
 * Default opacity 4%, width ~60%, no rotation, repeats on every printed page.
 */
export function DocumentWatermark({
  logoUrl,
  alt = "Watermark",
}: {
  logoUrl?: string | null;
  alt?: string;
}) {
  if (!logoUrl) return null;
  return (
    <div className={styles.watermarkLayer} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logoUrl} alt={alt} className={styles.watermarkImg} />
    </div>
  );
}

/**
 * Minimal, consistent QR verification footer for issued Quotation and Invoice documents.
 */
export function DocumentVerificationFooter({
  qrDataUrl,
  documentNumber,
  revisionNumber,
}: {
  qrDataUrl?: string | null;
  documentNumber?: string | null;
  revisionNumber?: number | null;
}) {
  if (!qrDataUrl) return null;
  return (
    <div className={styles.verificationFooter}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={qrDataUrl}
        alt="Document verification QR code"
        className={styles.verificationQr}
      />
      <div className={styles.verificationMeta}>
        <p className={styles.verificationLabel}>Scan to verify authenticity</p>
        {documentNumber && (
          <p className={styles.verificationSub}>
            {documentNumber}
            {revisionNumber && revisionNumber > 1
              ? ` · Rev ${revisionNumber}`
              : ""}
          </p>
        )}
      </div>
    </div>
  );
}
