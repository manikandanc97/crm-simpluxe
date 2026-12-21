import type { UnzipFile } from "fflate";

export interface SpreadsheetLimits {
  /** Maximum uploaded file size in bytes (default: 20 MB). */
  maxFileSizeBytes: number;
  /** Maximum total uncompressed XLSX ZIP payload in bytes (default: 100 MB). */
  maxUncompressedBytes: number;
  /** Maximum number of ZIP entries in an XLSX container (default: 500). */
  maxZipEntries: number;
  /** Maximum number of worksheets in an XLSX workbook (default: 10). */
  maxWorksheets: number;
  /** Maximum number of data rows per import (default: 50,000). */
  maxRows: number;
  /** Maximum number of columns per row (default: 100). */
  maxColumns: number;
  /** Maximum total cells per import (default: 1,000,000). */
  maxCells: number;
  /** Maximum character length of a single cell value (default: 10,000). */
  maxCellLength: number;
}

export const SPREADSHEET_LIMITS: Readonly<SpreadsheetLimits> = {
  maxFileSizeBytes: 20 * 1024 * 1024,
  maxUncompressedBytes: 100 * 1024 * 1024,
  maxZipEntries: 500,
  maxWorksheets: 10,
  maxRows: 50_000,
  maxColumns: 100,
  maxCells: 1_000_000,
  maxCellLength: 10_000,
};

export const SUPPORTED_SPREADSHEET_EXTENSIONS = ["csv", "xlsx"] as const;
export type SupportedSpreadsheetExtension =
  (typeof SUPPORTED_SPREADSHEET_EXTENSIONS)[number];

const PROTOTYPE_SENSITIVE_KEYS = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

const FORMULA_INJECTION_PREFIX_RE = /^[=+\-@\t\r]/;
const ZIP_LOCAL_HEADER_MAGIC = [0x50, 0x4b, 0x03, 0x04] as const;

export function isPrototypeSensitiveKey(key: string): boolean {
  return PROTOTYPE_SENSITIVE_KEYS.has(key.trim().toLowerCase()) ||
    PROTOTYPE_SENSITIVE_KEYS.has(key);
}

/**
 * Neutralize spreadsheet formula injection in untrusted text cells for CSV export.
 * Numbers, booleans, and Dates are preserved as-is.
 */
export function sanitizeCsvCell(value: unknown): unknown {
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
  const sanitized = sanitizeCsvCell(value);
  const str =
    sanitized instanceof Date ? sanitized.toISOString() : String(sanitized);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function getSpreadsheetExtension(filename: string): string {
  const parts = filename.trim().split(".");
  if (parts.length < 2) return "";
  return parts.pop()?.toLowerCase() ?? "";
}

function resolveLimits(
  overrides?: Partial<SpreadsheetLimits>,
): SpreadsheetLimits {
  return {
    ...SPREADSHEET_LIMITS,
    ...overrides,
  };
}

/**
 * Validate CSV bytes for UTF-8 encoding and absence of binary/NUL bytes.
 */
export function validateCsvBytes(bytes: Uint8Array): void {
  if (bytes.length === 0) {
    throw new Error("The CSV file is empty.");
  }

  // Reject UTF-16/UTF-32 BOMs which indicate non-UTF-8 encoding
  if (
    (bytes.length >= 2 &&
      ((bytes[0] === 0xff && bytes[1] === 0xfe) ||
        (bytes[0] === 0xfe && bytes[1] === 0xff))) ||
    (bytes.length >= 4 &&
      bytes[0] === 0x00 &&
      bytes[1] === 0x00 &&
      bytes[2] === 0xfe &&
      bytes[3] === 0xff)
  ) {
    throw new Error(
      "Unsupported CSV encoding. Please save the file as UTF-8 CSV.",
    );
  }

  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0x00) {
      throw new Error(
        "Invalid CSV file: binary or NUL bytes detected.",
      );
    }
  }

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const text = decoder.decode(bytes);
    if (text.trim().length === 0) {
      throw new Error("The CSV file is empty.");
    }
  } catch (err) {
    if (err instanceof Error && err.message === "The CSV file is empty.") {
      throw err;
    }
    throw new Error(
      "Invalid CSV text encoding. Please save the file as valid UTF-8.",
    );
  }
}

/**
 * Validate an XLSX ZIP container before full workbook parsing.
 * Uses streaming decompression (`fflate.Unzip`) so decompression bombs are
 * aborted during decompression if uncompressed bytes exceed `maxUncompressedBytes`.
 */
export async function validateXlsxContainer(
  bytes: Uint8Array,
  limits: SpreadsheetLimits,
): Promise<void> {
  if (bytes.length < 4) {
    throw new Error("Invalid XLSX file: file is too small or corrupted.");
  }

  for (let i = 0; i < ZIP_LOCAL_HEADER_MAGIC.length; i++) {
    if (bytes[i] !== ZIP_LOCAL_HEADER_MAGIC[i]) {
      throw new Error(
        "Invalid XLSX file signature. The file does not appear to be a valid .xlsx workbook.",
      );
    }
  }

  const { Unzip, UnzipInflate, UnzipPassThrough } = await import("fflate");

  let entryCount = 0;
  let worksheetCount = 0;
  let hasWorkbookXml = false;
  let totalUncompressedBytes = 0;
  let abortedError: Error | null = null;

  const unzip = new Unzip((file: UnzipFile) => {
    if (abortedError) return;

    entryCount += 1;
    if (entryCount > limits.maxZipEntries) {
      abortedError = new Error(
        `Workbook exceeds maximum ZIP entry limit (${limits.maxZipEntries}).`,
      );
      return;
    }

    const normalizedName = file.name.replace(/\\/g, "/");
    if (normalizedName === "xl/workbook.xml") {
      hasWorkbookXml = true;
    }
    if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(normalizedName)) {
      worksheetCount += 1;
      if (worksheetCount > limits.maxWorksheets) {
        abortedError = new Error(
          `Workbook contains too many worksheets (maximum ${limits.maxWorksheets}).`,
        );
        return;
      }
    }

    if (
      typeof file.originalSize === "number" &&
      totalUncompressedBytes + file.originalSize > limits.maxUncompressedBytes
    ) {
      abortedError = new Error(
        `Workbook uncompressed size exceeds the ${Math.round(limits.maxUncompressedBytes / (1024 * 1024))}MB safety limit.`,
      );
      return;
    }

    file.ondata = (err, chunk) => {
      if (abortedError) return;
      if (err) {
        abortedError = new Error(
          `Corrupted XLSX archive: ${err.message || "decompression failed"}`,
        );
        return;
      }
      totalUncompressedBytes += chunk.byteLength;
      if (totalUncompressedBytes > limits.maxUncompressedBytes) {
        abortedError = new Error(
          `Workbook uncompressed size exceeds the ${Math.round(limits.maxUncompressedBytes / (1024 * 1024))}MB safety limit.`,
        );
      }
    };

    file.start();
  });

  unzip.register(UnzipPassThrough);
  unzip.register(UnzipInflate);

  // Feed in 64 KB chunks so we can abort early if a decompression bomb triggers
  const CHUNK_SIZE = 65_536;
  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
    if (abortedError) break;
    const isLast = offset + CHUNK_SIZE >= bytes.length;
    const slice = bytes.subarray(offset, Math.min(offset + CHUNK_SIZE, bytes.length));
    try {
      unzip.push(slice, isLast);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(`Corrupted XLSX archive: ${reason}`);
    }
    if (abortedError) break;
  }

  if (abortedError) {
    throw abortedError;
  }

  if (!hasWorkbookXml || worksheetCount === 0) {
    throw new Error(
      "Invalid XLSX workbook: missing required workbook or worksheet structure.",
    );
  }
}

export interface ValidatedSpreadsheetFile {
  extension: SupportedSpreadsheetExtension;
  bytes: Uint8Array;
  limits: SpreadsheetLimits;
}

export function validateSpreadsheetMetadata(
  filename: string,
  size: number,
  limitOverrides?: Partial<SpreadsheetLimits>,
): { extension: SupportedSpreadsheetExtension; limits: SpreadsheetLimits } {
  const limits = resolveLimits(limitOverrides);
  const ext = getSpreadsheetExtension(filename);

  if (ext === "xls") {
    throw new Error(
      "Legacy .xls format is not supported. Please save the file as .xlsx or .csv and try again.",
    );
  }

  if (ext !== "csv" && ext !== "xlsx") {
    throw new Error(
      "Unsupported file format. Please upload a .csv or .xlsx file.",
    );
  }

  if (size === 0) {
    throw new Error("The uploaded file is empty.");
  }

  if (size > limits.maxFileSizeBytes) {
    const maxMb = Math.round(limits.maxFileSizeBytes / (1024 * 1024));
    throw new Error(`File exceeds ${maxMb}MB limit.`);
  }

  return { extension: ext, limits };
}

export async function validateSpreadsheetBytes(
  extension: SupportedSpreadsheetExtension,
  bytes: Uint8Array,
  limits: SpreadsheetLimits,
): Promise<void> {
  if (bytes.byteLength === 0) {
    throw new Error("The uploaded file is empty.");
  }

  if (bytes.byteLength > limits.maxFileSizeBytes) {
    const maxMb = Math.round(limits.maxFileSizeBytes / (1024 * 1024));
    throw new Error(`File exceeds ${maxMb}MB limit.`);
  }

  if (extension === "csv") {
    validateCsvBytes(bytes);
  } else {
    await validateXlsxContainer(bytes, limits);
  }
}

/**
 * Shared validation for spreadsheet imports (extension, size, signature, container/encoding).
 */
export async function validateSpreadsheetFile(
  file: File,
  limitOverrides?: Partial<SpreadsheetLimits>,
): Promise<ValidatedSpreadsheetFile> {
  const { extension, limits } = validateSpreadsheetMetadata(
    file.name,
    file.size,
    limitOverrides,
  );

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  await validateSpreadsheetBytes(extension, bytes, limits);

  return { extension, bytes, limits };
}

/**
 * Enforce row, column, cell count, and individual cell length limits on parsed tabular data.
 */
export function enforceGridLimits(
  rows: unknown[][],
  limits: SpreadsheetLimits,
): void {
  if (rows.length > limits.maxRows) {
    throw new Error(
      `Spreadsheet exceeds maximum row limit (${limits.maxRows.toLocaleString()} rows).`,
    );
  }

  let totalCells = 0;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;

    if (row.length > limits.maxColumns) {
      throw new Error(
        `Row ${r + 1} exceeds maximum column limit (${limits.maxColumns} columns).`,
      );
    }

    totalCells += row.length;
    if (totalCells > limits.maxCells) {
      throw new Error(
        `Spreadsheet exceeds maximum cell limit (${limits.maxCells.toLocaleString()} cells).`,
      );
    }

    for (let c = 0; c < row.length; c++) {
      const cell = row[c];
      if (cell === null || cell === undefined) continue;
      const len = typeof cell === "string" ? cell.length : String(cell).length;
      if (len > limits.maxCellLength) {
        throw new Error(
          `Cell at row ${r + 1}, column ${c + 1} exceeds maximum length (${limits.maxCellLength.toLocaleString()} characters).`,
        );
      }
    }
  }
}
