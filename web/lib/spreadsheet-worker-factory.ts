export function createSpreadsheetWorker(): Worker {
  return new Worker(new URL("./spreadsheet.worker.ts", import.meta.url));
}
