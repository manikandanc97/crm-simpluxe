---
name: bulk-import-export
description: Implement or review Simpluxe CRM CSV and XLSX parsing, bulk imports, export formatting, and row-level validation or error reporting.
---

# bulk-import-export

- Reuse [bulk-import-utils.ts](../../../web/lib/import/bulk-import-utils.ts), [spreadsheet security](../../../web/lib/import/spreadsheet-security.ts), the spreadsheet parser and worker, and [download.ts](../../../web/shared/utils/download.ts). Verified libraries were Papa Parse 5.5.4, read-excel-file 9.3.28, write-excel-file 4.1.1, and fflate 0.8.4.
- Accept supported CSV/XLSX only. Validate metadata and bytes through the shared limits before parsing. Preserve protections for XLSX decompression, row and column limits, and unsafe headers. Keep lazy parser loading and worker cancellation. Bound chunk sizes and concurrency and avoid retaining duplicate full-file buffers.
- Normalize mapped values consistently with the module's constraints. Detect duplicates within the file and against authorized tenant records. Keep row indices and field errors stable through validation, chunk submission, and failed-row downloads. Make retries safe and report partial success accurately.
- Validate each submitted batch again on the server. Use existing permissions and tenant-scoped queries for writes, deduplication, and exports. Apply current export permissions and filters server-side and minimize the columns returned. Reuse CSV escaping and formula neutralization. Write untrusted XLSX values as text cells.
- See [import regression tests](../../../web/tests/import/bulk-import-utils.spec.ts) for local conventions and the [Papa Parse docs](https://www.papaparse.com/docs) for CSV parser options.
