import type * as WriteExcelType from "write-excel-file/universal";
import {
  SpreadsheetLimits,
  isPrototypeSensitiveKey,
  sanitizeCsvCell,
  validateSpreadsheetMetadata,
} from "./spreadsheet-security";
import {
  loadExcelReader,
  loadPapaParse,
  parseSpreadsheetBytes,
  resetParserLoaders,
} from "./spreadsheet-parser";
import type {
  SpreadsheetWorkerRequest,
  SpreadsheetWorkerResponse,
} from "./spreadsheet.worker";

export {
  loadExcelReader,
  loadPapaParse,
  sanitizeCsvCell,
};
export { validateSpreadsheetFile } from "./spreadsheet-security";

export const IMPORT_TEMPLATE_HEADERS = [
  "Full Name *",
  "Company",
  "Email *",
  "Phone",
  "Country",
  "State",
  "City",
  "Lead Source",
  "Pipeline",
  "Status",
  "Priority",
  "Deal Value",
  "Currency",
  "Assigned To",
  "Tags",
  "Notes",
];

export const SAMPLE_DATA = [
  [
    "Mohan",
    "Sri Balaji Traders",
    "arunkumar@example.com",
    "+91 98765 43210",
    "India",
    "Tamil Nadu",
    "Coimbatore",
    "Website",
    "Sales Pipeline",
    "New Lead",
    "Medium",
    "5000",
    "INR",
    "Sales Manager",
    "Retail",
    "Example lead for reference only",
  ],
  [
    "Gowtham",
    "Aadhavan Technologies",
    "priya@example.com",
    "+91 91234 56789",
    "India",
    "Tamil Nadu",
    "Chennai",
    "Referral",
    "Sales Pipeline",
    "New Lead",
    "High",
    "8000",
    "INR",
    "Sales Executive",
    "IT",
    "Sample data only",
  ],
];

let excelWriterPromise: Promise<typeof WriteExcelType> | null = null;

/**
 * Lazily load and coalesce `write-excel-file/universal` so concurrent exports
 * share a single dynamic import and transient load failures reset for retry.
 */
export async function loadExcelWriter(): Promise<typeof WriteExcelType> {
  if (!excelWriterPromise) {
    excelWriterPromise = import("write-excel-file/universal").catch(
      (err: unknown) => {
        excelWriterPromise = null;
        const reason = err instanceof Error ? err.message : String(err);
        throw new Error(`Failed to load Excel writer: ${reason}`);
      },
    );
  }
  return excelWriterPromise;
}

export function resetSpreadsheetLoadersForTest(): void {
  resetParserLoaders();
  excelWriterPromise = null;
}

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

function triggerCsvDownload(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  triggerBlobDownload(blob, filename);
}

function toSafeExcelCell(
  value: unknown,
): string | number | boolean | Date | null {
  if (value === null || value === undefined) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  ) {
    return value;
  }
  return String(value);
}

export async function downloadSampleTemplate(
  type: "csv" | "xlsx" = "csv",
): Promise<void> {
  const data = [IMPORT_TEMPLATE_HEADERS, ...SAMPLE_DATA];

  if (type === "csv") {
    const Papa = await loadPapaParse();
    const sanitizedData = data.map((row) =>
      row.map((cell) => sanitizeCsvCell(cell)),
    );
    const csvContent = Papa.unparse(sanitizedData);
    triggerCsvDownload(csvContent, "lead_import_template.csv");
  } else {
    const { default: writeXlsxFile } = await loadExcelWriter();
    const sheetData = data.map((row) => row.map((cell) => toSafeExcelCell(cell)));
    const result = await writeXlsxFile(sheetData, { sheet: "Template" });
    const blob = await result.toBlob();
    triggerBlobDownload(blob, "lead_import_template.xlsx");
  }
}

export async function downloadFailedRows(
  failedRows: Record<string, unknown>[],
  type: "csv" | "xlsx" = "csv",
): Promise<void> {
  if (failedRows.length === 0) return;

  if (type === "csv") {
    const Papa = await loadPapaParse();
    const sanitizedRows = failedRows.map((row) => {
      const safeRow: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(row)) {
        if (isPrototypeSensitiveKey(key)) continue;
        safeRow[key] = sanitizeCsvCell(value);
      }
      return safeRow;
    });
    const csvContent = Papa.unparse(sanitizedRows);
    triggerCsvDownload(csvContent, "failed_leads_import.csv");
  } else {
    const { default: writeXlsxFile } = await loadExcelWriter();
    const headers: string[] = [];
    const seen = new Set<string>();
    for (const row of failedRows) {
      for (const key of Object.keys(row)) {
        if (isPrototypeSensitiveKey(key) || seen.has(key)) continue;
        seen.add(key);
        headers.push(key);
      }
    }
    const sheetData = [
      headers.map((h) => toSafeExcelCell(h)),
      ...failedRows.map((row) =>
        headers.map((h) => toSafeExcelCell(row[h])),
      ),
    ];
    const result = await writeXlsxFile(sheetData, {
      sheet: "Failed Rows",
      dateFormat: "yyyy-mm-dd",
    });
    const blob = await result.toBlob();
    triggerBlobDownload(blob, "failed_leads_import.xlsx");
  }
}

export interface ParseFileOptions {
  limits?: Partial<SpreadsheetLimits>;
  signal?: AbortSignal;
  timeoutMs?: number;
  useWorker?: boolean;
}

const DEFAULT_WORKER_TIMEOUT_MS = 30_000;
const MAX_CONCURRENT_WORKER_PARSES = 2;
let activeWorkerParses = 0;
let workerRequestId = 0;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error("Spreadsheet parsing was cancelled.");
  }
}

function parseInWorker(
  extension: "csv" | "xlsx",
  buffer: ArrayBuffer,
  limits: SpreadsheetLimits,
  options?: ParseFileOptions,
): Promise<Record<string, unknown>[]> {
  if (activeWorkerParses >= MAX_CONCURRENT_WORKER_PARSES) {
    return Promise.reject(
      new Error(
        "Too many spreadsheet imports are currently running. Please wait for one to finish.",
      ),
    );
  }

  const requestId = ++workerRequestId;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_WORKER_TIMEOUT_MS;
  activeWorkerParses += 1;

  return new Promise((resolve, reject) => {
    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let worker: Worker | null = null;

    const cleanup = (terminate: boolean) => {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
        timeoutId = undefined;
      }
      options?.signal?.removeEventListener("abort", onAbort);
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        if (terminate) {
          worker.terminate();
        }
        worker = null;
      }
      activeWorkerParses = Math.max(0, activeWorkerParses - 1);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup(true);
      reject(err);
    };

    const onAbort = () => {
      fail(new Error("Spreadsheet parsing was cancelled."));
    };

    if (options?.signal?.aborted) {
      fail(new Error("Spreadsheet parsing was cancelled."));
      return;
    }

    options?.signal?.addEventListener("abort", onAbort, { once: true });

    timeoutId = setTimeout(() => {
      fail(new Error("Spreadsheet parsing timed out."));
    }, timeoutMs);

    import("./spreadsheet-worker-factory")
      .then(({ createSpreadsheetWorker }) => {
        if (settled || options?.signal?.aborted) {
          fail(new Error("Spreadsheet parsing was cancelled."));
          return;
        }

        worker = createSpreadsheetWorker();

        worker.onmessage = (event: MessageEvent<SpreadsheetWorkerResponse>) => {
          const data = event.data;
          if (!data || data.id !== requestId) return;
          if (settled) return;
          settled = true;
          cleanup(true);
          if (data.ok) {
            resolve(data.records);
          } else {
            reject(new Error(data.error || "Failed to parse spreadsheet."));
          }
        };

        worker.onerror = (event: ErrorEvent) => {
          fail(
            new Error(event.message || "Spreadsheet worker encountered an error."),
          );
        };

        const payload: SpreadsheetWorkerRequest = {
          id: requestId,
          extension,
          buffer,
          limits,
        };
        worker.postMessage(payload, [buffer]);
      })
      .catch((err) => {
        fail(
          err instanceof Error
            ? err
            : new Error("Failed to initialize spreadsheet worker."),
        );
      });
  });
}

export async function parseFile(
  file: File,
  options?: ParseFileOptions,
): Promise<Record<string, unknown>[]> {
  throwIfAborted(options?.signal);
  const { extension, limits } = validateSpreadsheetMetadata(
    file.name,
    file.size,
    options?.limits,
  );
  throwIfAborted(options?.signal);

  const buffer = await file.arrayBuffer();
  throwIfAborted(options?.signal);

  if (typeof Worker !== "undefined" && options?.useWorker !== false) {
    return parseInWorker(extension, buffer, limits, options);
  }

  return parseSpreadsheetBytes(
    extension,
    new Uint8Array(buffer),
    limits,
    options?.signal,
  );
}
