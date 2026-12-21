/// <reference lib="webworker" />

import { parseSpreadsheetBytes } from "./spreadsheet-parser";
import type {
  SpreadsheetLimits,
  SupportedSpreadsheetExtension,
} from "./spreadsheet-security";

export interface SpreadsheetWorkerRequest {
  id: number;
  extension: SupportedSpreadsheetExtension;
  buffer: ArrayBuffer;
  limits: SpreadsheetLimits;
}

export type SpreadsheetWorkerResponse =
  | { id: number; ok: true; records: Record<string, unknown>[] }
  | { id: number; ok: false; error: string };

self.addEventListener(
  "message",
  async (event: MessageEvent<SpreadsheetWorkerRequest>) => {
    const { id, extension, buffer, limits } = event.data;
    try {
      const bytes = new Uint8Array(buffer);
      const records = await parseSpreadsheetBytes(extension, bytes, limits);
      const response: SpreadsheetWorkerResponse = { id, ok: true, records };
      self.postMessage(response);
    } catch (err) {
      const response: SpreadsheetWorkerResponse = {
        id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
      self.postMessage(response);
    }
  },
);
