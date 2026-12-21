import type PapaType from "papaparse";
import type * as ReadExcelType from "read-excel-file/universal";
import {
  type SpreadsheetLimits,
  type SupportedSpreadsheetExtension,
  enforceGridLimits,
  isPrototypeSensitiveKey,
  validateSpreadsheetBytes,
} from "./spreadsheet-security";

let excelReaderPromise: Promise<typeof ReadExcelType> | null = null;
let papaModulePromise: Promise<typeof PapaType> | null = null;

export async function loadExcelReader(): Promise<typeof ReadExcelType> {
  if (!excelReaderPromise) {
    excelReaderPromise = import("read-excel-file/universal").catch(
      (err: unknown) => {
        excelReaderPromise = null;
        const reason = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to load Excel reader: ${reason}`);
      },
    );
  }
  return excelReaderPromise;
}

export async function loadPapaParse(): Promise<typeof PapaType> {
  if (!papaModulePromise) {
    papaModulePromise = import("papaparse")
      .then((mod) => mod.default)
      .catch((err: unknown) => {
        papaModulePromise = null;
        const reason = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to load CSV parser: ${reason}`);
      });
  }
  return papaModulePromise;
}

export function resetParserLoaders(): void {
  excelReaderPromise = null;
  papaModulePromise = null;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error("Spreadsheet parsing was cancelled.");
  }
}

/**
 * Normalize raw header cells: trim strings, drop prototype-sensitive keys,
 * and disambiguate duplicate headers deterministically.
 */
function buildNormalizedHeaders(rawHeaderRow: unknown[]): (string | null)[] {
  const counts = new Map<string, number>();
  return rawHeaderRow.map((cell) => {
    if (cell === null || cell === undefined) return null;
    const base = String(cell).trim();
    if (!base || isPrototypeSensitiveKey(base)) return null;

    const prev = counts.get(base) ?? 0;
    counts.set(base, prev + 1);
    return prev === 0 ? base : `${base} (${prev + 1})`;
  });
}

export function rowsToRecords(
  rawRows: unknown[][],
  limits: SpreadsheetLimits,
): Record<string, unknown>[] {
  if (rawRows.length === 0) return [];

  enforceGridLimits(rawRows, limits);

  const [headerRow, ...dataRows] = rawRows;
  const headers = buildNormalizedHeaders(headerRow);
  const records: Record<string, unknown>[] = [];

  for (const row of dataRows) {
    if (!row) continue;
    let hasValue = false;
    const record: Record<string, unknown> = {};

    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (!header) continue;
      const cell = row[c];
      if (cell === null || cell === undefined || cell === "") continue;

      hasValue = true;
      Object.defineProperty(record, header, {
        value: cell,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }

    if (hasValue) {
      records.push(record);
    }
  }

  return records;
}

export async function parseSpreadsheetBytes(
  extension: SupportedSpreadsheetExtension,
  bytes: Uint8Array,
  limits: SpreadsheetLimits,
  signal?: AbortSignal,
): Promise<Record<string, unknown>[]> {
  throwIfAborted(signal);
  await validateSpreadsheetBytes(extension, bytes, limits);
  throwIfAborted(signal);

  if (extension === "csv") {
    const Papa = await loadPapaParse();
    throwIfAborted(signal);
    const csvText = new TextDecoder("utf-8").decode(bytes);

    return new Promise((resolve, reject) => {
      Papa.parse<string[]>(csvText, {
        header: false,
        skipEmptyLines: true,
        complete: (results) => {
          try {
            throwIfAborted(signal);
            if (results.errors.length > 0 && results.data.length === 0) {
              reject(
                new Error(
                  results.errors[0]?.message || "Failed to parse CSV file.",
                ),
              );
              return;
            }
            resolve(rowsToRecords(results.data, limits));
          } catch (err) {
            reject(err);
          }
        },
        error: (error: unknown) =>
          reject(error instanceof Error ? error : new Error(String(error))),
      });
    });
  }

  const { readSheet } = await loadExcelReader();
  throwIfAborted(signal);

  const rawRows = await readSheet(bytes);
  throwIfAborted(signal);

  if (!rawRows || rawRows.length === 0) {
    throw new Error("No readable rows found in spreadsheet.");
  }

  return rowsToRecords(rawRows, limits);
}
