import { createHash } from "crypto";
import { strFromU8, unzipSync } from "fflate";
import { ApiError } from "@/lib/server/http";

export const BACKUP_FORMAT = "simpluxe-crm-backup";
export const BACKUP_SCHEMA_VERSION = "1.0";
export const MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024; // 50 MB compressed
export const MAX_BACKUP_UNCOMPRESSED_BYTES = 150 * 1024 * 1024; // 150 MB uncompressed
export const MAX_BACKUP_ENTRIES = 60;

/**
 * Exact dataset order used by /api/crm/settings/backup/export for SHA-256 hashing.
 * Do NOT reorder — changing this breaks checksum verification on existing backups.
 */
export const BACKUP_DATASET_KEYS = [
  "tenant",
  "invoiceSettings",
  "revenueTargets",
  "companies",
  "customers",
  "leads",
  "deals",
  "projects",
  "projectMilestones",
  "projectPaymentSchedules",
  "projectPaymentAllocations",
  "quotations",
  "invoices",
  "invoiceItems",
  "payments",
  "tasks",
  "meetings",
  "notes",
  "timelineEvents",
  "attachments",
] as const;

export type BackupDatasetKey = (typeof BACKUP_DATASET_KEYS)[number];

export interface BackupManifest {
  format: string;
  schemaVersion: string;
  createdAt: string;
  tenantId: string;
  tenantSlug?: string;
  tenantName?: string;
  exportedBy?: {
    id?: string;
    name?: string;
    email?: string;
  };
  recordCounts: Record<string, number>;
  totalRecords: number;
  sha256: string;
  excludedSensitiveTables?: string[];
}

export type BackupDatasets = Record<BackupDatasetKey, unknown>;

export interface ParsedBackupArchive {
  manifest: BackupManifest;
  datasets: BackupDatasets;
  computedChecksum: string;
  checksumValid: boolean;
  recordCounts: Record<BackupDatasetKey, number>;
  totalRecords: number;
  fileSizeBytes: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSafeArchivePath(path: string): boolean {
  if (!path || path.length > 200) return false;
  if (path.startsWith("/") || path.startsWith("\\")) return false;
  if (path.includes("..") || path.includes("\\") || path.includes("\0")) return false;
  return true;
}

export function parseBackupZipBuffer(buffer: Buffer): ParsedBackupArchive {
  if (buffer.byteLength === 0) {
    throw new ApiError(400, "Uploaded backup file is empty.");
  }
  if (buffer.byteLength > MAX_BACKUP_FILE_BYTES) {
    throw new ApiError(
      413,
      `Backup archive exceeds the ${Math.round(MAX_BACKUP_FILE_BYTES / (1024 * 1024))} MB upload limit.`
    );
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(new Uint8Array(buffer));
  } catch {
    throw new ApiError(400, "Invalid or corrupted ZIP archive.");
  }

  const entryNames = Object.keys(unzipped);
  if (entryNames.length === 0) {
    throw new ApiError(400, "Backup archive contains no files.");
  }
  if (entryNames.length > MAX_BACKUP_ENTRIES) {
    throw new ApiError(400, "Backup archive contains too many entries and was rejected.");
  }

  let totalUncompressed = 0;
  for (const name of entryNames) {
    if (!isSafeArchivePath(name)) {
      throw new ApiError(400, "Backup archive contains an unsafe file path.");
    }
    totalUncompressed += unzipped[name]?.byteLength ?? 0;
    if (totalUncompressed > MAX_BACKUP_UNCOMPRESSED_BYTES) {
      throw new ApiError(413, "Backup archive expands beyond the allowed safety limit.");
    }
  }

  const manifestBytes = unzipped["manifest.json"];
  if (!manifestBytes) {
    throw new ApiError(400, "Backup archive is missing manifest.json.");
  }

  let manifest: BackupManifest;
  try {
    const parsed = JSON.parse(strFromU8(manifestBytes)) as unknown;
    if (!isPlainObject(parsed)) {
      throw new Error("Manifest is not an object");
    }
    manifest = parsed as unknown as BackupManifest;
  } catch {
    throw new ApiError(400, "manifest.json is corrupted or unreadable.");
  }

  if (manifest.format !== BACKUP_FORMAT) {
    throw new ApiError(
      400,
      "Unsupported backup format. Please upload a valid Simpluxe CRM backup ZIP archive."
    );
  }
  if (manifest.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    throw new ApiError(
      400,
      `Unsupported backup schema version (${String(manifest.schemaVersion ?? "unknown")}). Expected ${BACKUP_SCHEMA_VERSION}.`
    );
  }
  if (typeof manifest.tenantId !== "string" || !manifest.tenantId.trim()) {
    throw new ApiError(400, "Backup manifest is missing a valid workspace identifier.");
  }
  if (typeof manifest.sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(manifest.sha256)) {
    throw new ApiError(400, "Backup manifest is missing a valid SHA-256 checksum.");
  }

  const hash = createHash("sha256");
  const datasets = {} as BackupDatasets;
  const recordCounts = {} as Record<BackupDatasetKey, number>;

  for (const key of BACKUP_DATASET_KEYS) {
    const entryBytes = unzipped[`data/${key}.json`];
    if (!entryBytes) {
      throw new ApiError(400, `Backup archive is missing required dataset: data/${key}.json.`);
    }

    const rawText = strFromU8(entryBytes);
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new ApiError(400, `Dataset data/${key}.json contains invalid JSON.`);
    }

    // Match the exact SHA-256 calculation used in export/route.ts
    hash.update(key);
    hash.update("\n");
    hash.update(rawText);
    hash.update("\n");

    datasets[key] = parsed;

    if (Array.isArray(parsed)) {
      recordCounts[key] = parsed.length;
    } else if (parsed === null || parsed === undefined) {
      recordCounts[key] = 0;
    } else {
      recordCounts[key] = 1;
    }
  }

  const computedChecksum = hash.digest("hex");
  const checksumValid = computedChecksum.toLowerCase() === manifest.sha256.toLowerCase();
  const totalRecords = Object.values(recordCounts).reduce((sum, count) => sum + count, 0);

  return {
    manifest,
    datasets,
    computedChecksum,
    checksumValid,
    recordCounts,
    totalRecords,
    fileSizeBytes: buffer.byteLength,
  };
}

export async function readBackupFileFromRequest(request: Request): Promise<Buffer> {
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    throw new ApiError(400, "Expected multipart/form-data with a backup ZIP file.");
  }

  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    throw new ApiError(400, "Please select a backup .zip file to upload.");
  }
  if (file.size === 0) {
    throw new ApiError(400, "Selected backup file is empty.");
  }
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    throw new ApiError(
      413,
      `Backup file exceeds the ${Math.round(MAX_BACKUP_FILE_BYTES / (1024 * 1024))} MB limit.`
    );
  }

  const arrayBuffer = await file.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export const RESTORE_MODULE_LABELS: Record<BackupDatasetKey, string> = {
  tenant: "Workspace Profile",
  invoiceSettings: "Invoice Settings",
  revenueTargets: "Revenue Targets",
  companies: "Companies",
  customers: "Customers",
  leads: "Leads",
  deals: "Deals",
  projects: "Projects",
  projectMilestones: "Project Milestones",
  projectPaymentSchedules: "Payment Schedules",
  projectPaymentAllocations: "Payment Allocations",
  quotations: "Quotations",
  invoices: "Invoices",
  invoiceItems: "Invoice Line Items",
  payments: "Payments",
  tasks: "Tasks",
  meetings: "Meetings",
  notes: "Notes",
  timelineEvents: "Timeline Events",
  attachments: "Attachment Metadata",
};
