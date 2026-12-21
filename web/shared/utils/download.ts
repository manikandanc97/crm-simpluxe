const FORMULA_INJECTION_PREFIX_RE = /^[=+\-@\t\r]/;

function sanitizeCsvValue(value: unknown): unknown {
  if (value === null || value === undefined) return "";
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  ) {
    return value;
  }
  const str = String(value);
  if (FORMULA_INJECTION_PREFIX_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Format and escape a single value for RFC 4180 CSV output with formula injection protection.
 */
export function escapeCsvValue(value: unknown): string {
  const sanitized = sanitizeCsvValue(value);
  const str =
    sanitized instanceof Date ? sanitized.toISOString() : String(sanitized);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Trigger a browser download for a Blob and revoke the object URL shortly afterward.
 */
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
