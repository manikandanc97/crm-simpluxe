import axios from "axios";
import apiClient from "@/shared/lib/api/client";

export type BackupFrequency = "daily" | "weekly";
export type BackupMode = "manual" | "auto";
export type BackupDestination = "folder" | "download";
export type BackupStatus = "success" | "failed";
export type FolderPermissionState = "granted" | "prompt" | "denied" | "none" | "unsupported";

export interface LocalBackupConfig {
  tenantId: string;
  autoBackupEnabled: boolean;
  frequency: BackupFrequency;
  retentionCount: number;
  folderName: string | null;
  lastBackupAt: string | null;
  lastBackupStatus: BackupStatus | null;
  lastBackupError: string | null;
  lastBackupDestination: BackupDestination | null;
  lastBackupFileName: string | null;
  lastBackupSizeBytes: number | null;
  lastBackupRecordCount: number | null;
  lastBackupChecksum: string | null;
}

export interface BackupHistoryEntry {
  id: string;
  tenantId: string;
  fileName: string;
  createdAt: string;
  sizeBytes: number;
  recordCount: number;
  checksum: string | null;
  mode: BackupMode;
  destination: BackupDestination;
  status: BackupStatus;
  error: string | null;
}

export interface PerformBackupResult {
  fileName: string;
  sizeBytes: number;
  recordCount: number;
  checksum: string | null;
  destination: BackupDestination;
  createdAt: string;
  prunedCount: number;
}

interface BackupDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
  entries?: () => AsyncIterable<[string, FileSystemHandle]>;
}

const DB_NAME = "simpluxe-local-backup-db";
const DB_VERSION = 1;
const STORE_CONFIG = "config";
const STORE_HANDLES = "handles";
const STORE_HISTORY = "history";
const MAX_HISTORY_PER_TENANT = 20;
const BACKUP_FILE_PREFIX = "simpluxe-backup-";
const BACKUP_FILE_SUFFIX = ".zip";

export const DEFAULT_RETENTION_COUNT = 7;
export const RETENTION_OPTIONS = [5, 7, 14, 30] as const;

export function createDefaultBackupConfig(tenantId: string): LocalBackupConfig {
  return {
    tenantId,
    autoBackupEnabled: true,
    frequency: "daily",
    retentionCount: DEFAULT_RETENTION_COUNT,
    folderName: null,
    lastBackupAt: null,
    lastBackupStatus: null,
    lastBackupError: null,
    lastBackupDestination: null,
    lastBackupFileName: null,
    lastBackupSizeBytes: null,
    lastBackupRecordCount: null,
    lastBackupChecksum: null,
  };
}

export function isFolderPickerSupported(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

function isIndexedDbSupported(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openBackupDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbSupported()) {
      reject(new Error("IndexedDB is not supported in this browser."));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CONFIG)) {
        db.createObjectStore(STORE_CONFIG, { keyPath: "tenantId" });
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES);
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        const historyStore = db.createObjectStore(STORE_HISTORY, { keyPath: "id" });
        historyStore.createIndex("tenantId", "tenantId", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open local backup database."));
  });
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openBackupDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = operation(store);

        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB operation failed."));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
        tx.onabort = () => db.close();
      })
  );
}

export async function getBackupConfig(tenantId: string): Promise<LocalBackupConfig> {
  if (!tenantId || !isIndexedDbSupported()) {
    return createDefaultBackupConfig(tenantId);
  }
  const stored = await runTx<LocalBackupConfig | undefined>(
    STORE_CONFIG,
    "readonly",
    (store) => store.get(tenantId)
  );
  return stored ? { ...createDefaultBackupConfig(tenantId), ...stored } : createDefaultBackupConfig(tenantId);
}

export async function saveBackupConfig(config: LocalBackupConfig): Promise<LocalBackupConfig> {
  await runTx(STORE_CONFIG, "readwrite", (store) => store.put(config));
  return config;
}

export async function getSavedDirectoryHandle(tenantId: string): Promise<BackupDirectoryHandle | null> {
  if (!tenantId || !isIndexedDbSupported()) return null;
  const handle = await runTx<BackupDirectoryHandle | undefined>(
    STORE_HANDLES,
    "readonly",
    (store) => store.get(tenantId)
  );
  return handle ?? null;
}

export async function saveDirectoryHandle(
  tenantId: string,
  handle: BackupDirectoryHandle
): Promise<void> {
  await runTx(STORE_HANDLES, "readwrite", (store) => store.put(handle, tenantId));
}

export async function clearDirectoryHandle(tenantId: string): Promise<LocalBackupConfig> {
  if (isIndexedDbSupported()) {
    await runTx(STORE_HANDLES, "readwrite", (store) => store.delete(tenantId));
  }
  const current = await getBackupConfig(tenantId);
  return saveBackupConfig({
    ...current,
    folderName: null,
  });
}

export async function checkFolderPermission(tenantId: string): Promise<FolderPermissionState> {
  if (!isFolderPickerSupported()) return "unsupported";
  const handle = await getSavedDirectoryHandle(tenantId);
  if (!handle) return "none";

  try {
    if (typeof handle.queryPermission === "function") {
      const status = await handle.queryPermission({ mode: "readwrite" });
      if (status === "granted" || status === "prompt" || status === "denied") {
        return status;
      }
    }
    return "prompt";
  } catch {
    return "prompt";
  }
}

export async function requestFolderPermission(tenantId: string): Promise<FolderPermissionState> {
  if (!isFolderPickerSupported()) return "unsupported";
  const handle = await getSavedDirectoryHandle(tenantId);
  if (!handle) return "none";

  try {
    if (typeof handle.requestPermission === "function") {
      const status = await handle.requestPermission({ mode: "readwrite" });
      if (status === "granted" || status === "prompt" || status === "denied") {
        return status;
      }
    }
    return "denied";
  } catch {
    return "denied";
  }
}

export async function pickBackupFolder(tenantId: string): Promise<LocalBackupConfig> {
  if (!isFolderPickerSupported()) {
    throw new Error("Your browser does not support direct local folder selection. Use Chrome or Edge, or use manual download.");
  }

  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { mode?: "read" | "readwrite"; id?: string }) => Promise<BackupDirectoryHandle>;
  }).showDirectoryPicker;

  const handle = await picker({ mode: "readwrite", id: "simpluxe-crm-backups" });
  await saveDirectoryHandle(tenantId, handle);

  const current = await getBackupConfig(tenantId);
  return saveBackupConfig({
    ...current,
    folderName: handle.name,
  });
}

export async function getBackupHistory(tenantId: string): Promise<BackupHistoryEntry[]> {
  if (!tenantId || !isIndexedDbSupported()) return [];

  const db = await openBackupDb();
  return new Promise<BackupHistoryEntry[]>((resolve, reject) => {
    const tx = db.transaction(STORE_HISTORY, "readonly");
    const store = tx.objectStore(STORE_HISTORY);
    const index = store.index("tenantId");
    const req = index.getAll(tenantId);

    req.onsuccess = () => {
      const rows = (req.result as BackupHistoryEntry[]) ?? [];
      rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      resolve(rows);
    };
    req.onerror = () => reject(req.error ?? new Error("Failed to read backup history."));
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
    tx.onabort = () => db.close();
  });
}

async function addBackupHistoryEntry(entry: BackupHistoryEntry): Promise<void> {
  await runTx(STORE_HISTORY, "readwrite", (store) => store.put(entry));

  const all = await getBackupHistory(entry.tenantId);
  if (all.length > MAX_HISTORY_PER_TENANT) {
    const toRemove = all.slice(MAX_HISTORY_PER_TENANT);
    const db = await openBackupDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_HISTORY, "readwrite");
      const store = tx.objectStore(STORE_HISTORY);
      for (const old of toRemove) {
        store.delete(old.id);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  }
}

export async function clearBackupHistory(tenantId: string): Promise<void> {
  if (!tenantId || !isIndexedDbSupported()) return;
  const rows = await getBackupHistory(tenantId);
  if (rows.length === 0) return;

  const db = await openBackupDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_HISTORY, "readwrite");
    const store = tx.objectStore(STORE_HISTORY);
    for (const row of rows) {
      store.delete(row.id);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to clear backup history."));
    };
  });
}

export function isBackupDue(config: LocalBackupConfig): boolean {
  if (!config.autoBackupEnabled) return false;
  if (!config.lastBackupAt) return true;

  const last = new Date(config.lastBackupAt).getTime();
  if (Number.isNaN(last)) return true;

  const intervalMs =
    config.frequency === "weekly" ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  return Date.now() - last >= intervalMs;
}

export function triggerBrowserDownload(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function saveZipToFolder(
  handle: BackupDirectoryHandle,
  fileName: string,
  blob: Blob
): Promise<void> {
  const fileHandle = await handle.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
}

async function pruneOldBackupsInFolder(
  handle: BackupDirectoryHandle,
  retentionCount: number
): Promise<number> {
  if (retentionCount <= 0 || typeof handle.entries !== "function") return 0;

  const files: { name: string; lastModified: number }[] = [];

  for await (const [name, entry] of handle.entries()) {
    if (
      entry.kind === "file" &&
      name.startsWith(BACKUP_FILE_PREFIX) &&
      name.endsWith(BACKUP_FILE_SUFFIX)
    ) {
      try {
        const file = await (entry as FileSystemFileHandle).getFile();
        files.push({ name, lastModified: file.lastModified });
      } catch {
        // Skip unreadable entries
      }
    }
  }

  if (files.length <= retentionCount) return 0;

  files.sort((a, b) => b.lastModified - a.lastModified);
  const toDelete = files.slice(retentionCount);

  let pruned = 0;
  for (const file of toDelete) {
    try {
      await handle.removeEntry(file.name);
      pruned += 1;
    } catch {
      // Ignore deletion errors for locked/removed files
    }
  }
  return pruned;
}

function parseFilenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = header.match(/filename="([^"]+)"/i);
  return match?.[1] ?? null;
}

async function extractApiErrorMessage(error: unknown): Promise<string> {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data;
    if (data instanceof Blob) {
      try {
        const text = await data.text();
        const parsed = JSON.parse(text) as { message?: string; error?: string };
        if (parsed.message) return parsed.message;
        if (parsed.error) return parsed.error;
      } catch {
        // Fallback below
      }
    } else if (data && typeof data === "object") {
      const parsed = data as { message?: string; error?: string };
      if (parsed.message) return parsed.message;
      if (parsed.error) return parsed.error;
    }
    if (error.message) return error.message;
  }
  return error instanceof Error ? error.message : "Failed to export workspace backup.";
}

export async function performLocalBackup(options: {
  tenantId: string;
  mode: BackupMode;
  destination: "auto" | "download" | "folder";
}): Promise<PerformBackupResult> {
  const { tenantId, mode, destination } = options;
  const config = await getBackupConfig(tenantId);
  const createdAt = new Date().toISOString();

  try {
    const response = await apiClient.post<Blob>("/crm/settings/backup/export", undefined, {
      responseType: "blob",
      timeout: 60000,
      headers: {
        "Cache-Control": "no-store",
      },
    });

    const blob = response.data;
    const headers = response.headers as Record<string, string | undefined>;
    const fileName =
      headers["x-backup-filename"] ||
      parseFilenameFromDisposition(headers["content-disposition"] ?? null) ||
      `simpluxe-backup-${createdAt.slice(0, 10)}.zip`;
    const recordCount = Number(headers["x-backup-total-records"] || "0") || 0;
    const checksum = headers["x-backup-checksum"] ?? null;

    let resolvedDestination: BackupDestination = "download";
    let prunedCount = 0;

    if (destination === "folder" || destination === "auto") {
      const handle = await getSavedDirectoryHandle(tenantId);
      const permission = handle ? await checkFolderPermission(tenantId) : "none";

      if (handle && permission === "granted") {
        await saveZipToFolder(handle, fileName, blob);
        prunedCount = await pruneOldBackupsInFolder(handle, config.retentionCount);
        resolvedDestination = "folder";
      } else if (destination === "folder") {
        throw new Error("Local backup folder is not authorized. Please connect or grant access first.");
      } else {
        triggerBrowserDownload(fileName, blob);
        resolvedDestination = "download";
      }
    } else {
      triggerBrowserDownload(fileName, blob);
      resolvedDestination = "download";
    }

    await saveBackupConfig({
      ...config,
      lastBackupAt: createdAt,
      lastBackupStatus: "success",
      lastBackupError: null,
      lastBackupDestination: resolvedDestination,
      lastBackupFileName: fileName,
      lastBackupSizeBytes: blob.size,
      lastBackupRecordCount: recordCount,
      lastBackupChecksum: checksum,
    });

    await addBackupHistoryEntry({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      tenantId,
      fileName,
      createdAt,
      sizeBytes: blob.size,
      recordCount,
      checksum,
      mode,
      destination: resolvedDestination,
      status: "success",
      error: null,
    });

    return {
      fileName,
      sizeBytes: blob.size,
      recordCount,
      checksum,
      destination: resolvedDestination,
      createdAt,
      prunedCount,
    };
  } catch (error) {
    const message = await extractApiErrorMessage(error);

    await saveBackupConfig({
      ...config,
      lastBackupStatus: "failed",
      lastBackupError: message,
    });

    await addBackupHistoryEntry({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      tenantId,
      fileName: `simpluxe-backup-${createdAt.slice(0, 10)}.zip`,
      createdAt,
      sizeBytes: 0,
      recordCount: 0,
      checksum: null,
      mode,
      destination: destination === "folder" ? "folder" : "download",
      status: "failed",
      error: message,
    });

    throw error instanceof Error ? error : new Error(message);
  }
}

export function formatBackupBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
}

export type RestoreMode = "merge" | "replace";

export interface BackupPreviewModule {
  key: string;
  label: string;
  backupCount: number;
  currentCount: number;
}

export interface BackupPreviewResult {
  canProceed: boolean;
  checksumValid: boolean;
  tenantMatch: boolean;
  manifest: {
    format: string;
    schemaVersion: string;
    createdAt: string;
    tenantId: string;
    tenantName: string | null;
    tenantSlug: string | null;
    exportedBy: { id?: string; name?: string; email?: string } | null;
    totalRecords: number;
    sha256: string;
  };
  fileSizeBytes: number;
  modules: BackupPreviewModule[];
  warnings: string[];
}

export interface BackupRestoreResult {
  mode: RestoreMode;
  totalRestored: number;
  totalSkipped: number;
  durationMs: number;
  summary: Record<string, { label: string; restored: number; skipped: number }>;
}

export async function previewBackupArchive(file: File): Promise<BackupPreviewResult> {
  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await apiClient.post<{ success: boolean; data: BackupPreviewResult }>(
      "/crm/settings/backup/preview",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 60000,
      }
    );
    return response.data.data;
  } catch (error) {
    const message = await extractApiErrorMessage(error);
    throw new Error(message);
  }
}

export async function restoreBackupArchive(options: {
  file: File;
  mode: RestoreMode;
  confirmPhrase?: string;
}): Promise<BackupRestoreResult> {
  const formData = new FormData();
  formData.append("file", options.file);
  formData.append("mode", options.mode);
  if (options.confirmPhrase) {
    formData.append("confirmPhrase", options.confirmPhrase);
  }

  try {
    const response = await apiClient.post<{ success: boolean; data: BackupRestoreResult }>(
      "/crm/settings/backup/restore",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 120000,
      }
    );
    return response.data.data;
  } catch (error) {
    const message = await extractApiErrorMessage(error);
    throw new Error(message);
  }
}
