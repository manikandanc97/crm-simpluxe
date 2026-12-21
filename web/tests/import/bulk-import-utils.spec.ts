import { expect, test } from "@playwright/test";
import writeXlsxFile from "write-excel-file/universal";
import { zipSync, strToU8 } from "fflate";
import {
  downloadFailedRows,
  downloadSampleTemplate,
  loadExcelReader,
  loadExcelWriter,
  loadPapaParse,
  parseFile,
  resetSpreadsheetLoadersForTest,
  sanitizeCsvCell,
  validateSpreadsheetFile,
} from "../../lib/import/bulk-import-utils";
import { escapeCsvValue } from "../../lib/import/spreadsheet-security";

interface CapturedDownload {
  filename: string;
  href: string;
  blob?: Blob;
}

// Lightweight DOM/URL shims for isolated Node execution inside Playwright runner
let activeShimRestore: (() => void) | null = null;

function installBrowserShims() {
  if (activeShimRestore) {
    activeShimRestore();
  }

  const originalDocumentDesc = Object.getOwnPropertyDescriptor(globalThis, "document");
  const originalUrlDesc = Object.getOwnPropertyDescriptor(globalThis, "URL");

  const downloads: CapturedDownload[] = [];
  const revokedUrls: string[] = [];
  const blobRegistry = new Map<string, Blob>();
  let urlCounter = 0;

  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: {
      createElement: () => {
        const el = {
          href: "",
          download: "",
          click: () => {
            downloads.push({
              filename: el.download,
              href: el.href,
              blob: blobRegistry.get(el.href),
            });
          },
        };
        return el;
      },
    },
  });

  Object.defineProperty(globalThis, "URL", {
    configurable: true,
    writable: true,
    value: {
      createObjectURL: (blob: Blob) => {
        urlCounter += 1;
        const url = `blob:mock-url-${urlCounter}`;
        blobRegistry.set(url, blob);
        return url;
      },
      revokeObjectURL: (url: string) => {
        revokedUrls.push(url);
        blobRegistry.delete(url);
      },
    },
  });

  const restore = () => {
    if (originalDocumentDesc) {
      Object.defineProperty(globalThis, "document", originalDocumentDesc);
    } else {
      delete (globalThis as Record<string, unknown>).document;
    }

    if (originalUrlDesc) {
      Object.defineProperty(globalThis, "URL", originalUrlDesc);
    } else {
      delete (globalThis as Record<string, unknown>).URL;
    }

    if (activeShimRestore === restore) {
      activeShimRestore = null;
    }
  };

  activeShimRestore = restore;
  return { downloads, revokedUrls, restore };
}

async function makeXlsxFile(
  rows: (string | number | boolean | Date | null)[][],
  filename = "leads.xlsx",
): Promise<File> {
  const result = await writeXlsxFile(rows, {
    sheet: "Leads",
    dateFormat: "yyyy-mm-dd",
  });
  const blob = await result.toBlob();
  return new File([blob], filename, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

test.describe("Phase 4.2: Secure Spreadsheet Processing & Compatibility", () => {
  test.beforeEach(() => {
    resetSpreadsheetLoadersForTest();
  });

  test.afterEach(() => {
    activeShimRestore?.();
  });

  test("coalesces concurrent dynamic imports of excel reader, writer, and papaparse", async () => {
    const [r1, r2, w1, w2, p1, p2] = await Promise.all([
      loadExcelReader(),
      loadExcelReader(),
      loadExcelWriter(),
      loadExcelWriter(),
      loadPapaParse(),
      loadPapaParse(),
    ]);
    expect(r1).toBe(r2);
    expect(w1).toBe(w2);
    expect(p1).toBe(p2);
    expect(typeof r1.readSheet).toBe("function");
    expect(typeof w1.default).toBe("function");
    expect(typeof p1.parse).toBe("function");
  });

  test("supports loader reset for retry after transient failure", async () => {
    const first = await loadExcelReader();
    resetSpreadsheetLoadersForTest();
    const second = await loadExcelReader();
    expect(typeof first.readSheet).toBe("function");
    expect(typeof second.readSheet).toBe("function");
  });

  test("parses valid CSV files via lazy-loaded papaparse", async () => {
    installBrowserShims();
    const csv = "Full Name *,Email *\nAlice,alice@acme.com\nBob,bob@acme.com\n";
    const file = new File([csv], "leads.csv", { type: "text/csv" });
    const rows = await parseFile(file);
    expect(rows).toEqual([
      { "Full Name *": "Alice", "Email *": "alice@acme.com" },
      { "Full Name *": "Bob", "Email *": "bob@acme.com" },
    ]);
  });

  test("parses valid XLSX files via lazy-loaded read-excel-file", async () => {
    installBrowserShims();
    const file = await makeXlsxFile([
      ["Full Name *", "Email *"],
      ["Charlie", "charlie@acme.com"],
    ]);

    const rows = await parseFile(file);
    expect(rows).toEqual([
      { "Full Name *": "Charlie", "Email *": "charlie@acme.com" },
    ]);
  });

  test("handles concurrent imports safely", async () => {
    const csvFile = new File(["Name,Email\nA,a@test.com"], "a.csv", {
      type: "text/csv",
    });
    const xlsxFile = await makeXlsxFile([
      ["Name", "Email"],
      ["B", "b@test.com"],
    ]);

    const [csvRows, xlsxRows] = await Promise.all([
      parseFile(csvFile),
      parseFile(xlsxFile),
    ]);

    expect(csvRows).toEqual([{ Name: "A", Email: "a@test.com" }]);
    expect(xlsxRows).toEqual([{ Name: "B", Email: "b@test.com" }]);
  });

  test("rejects unsupported formats, legacy .xls, and empty files with clear messages", async () => {
    const txtFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    await expect(parseFile(txtFile)).rejects.toThrow("Unsupported file format");

    const xlsFile = new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])], "old.xls");
    await expect(parseFile(xlsFile)).rejects.toThrow(
      "Legacy .xls format is not supported",
    );

    const emptyCsv = new File([""], "empty.csv", { type: "text/csv" });
    await expect(parseFile(emptyCsv)).rejects.toThrow("empty");
  });

  test("rejects empty worksheets", async () => {
    const emptyXlsx = await makeXlsxFile([], "empty-sheet.xlsx");
    await expect(parseFile(emptyXlsx)).rejects.toThrow("No readable rows");
  });

  test("rejects invalid file signatures, arbitrary ZIPs, corrupted workbooks, and binary CSVs", async () => {
    const fakeXlsx = new File(["not a zip"], "fake.xlsx");
    await expect(parseFile(fakeXlsx)).rejects.toThrow(
      "Invalid XLSX file signature",
    );

    const arbitraryZipBytes = zipSync({ "hello.txt": strToU8("world") });
    const arbitraryZip = new File(
      [new Uint8Array(arbitraryZipBytes)],
      "renamed.xlsx",
    );
    await expect(parseFile(arbitraryZip)).rejects.toThrow(
      "Invalid XLSX workbook",
    );

    // Valid PK header followed by garbage
    const corruptXlsx = new File(
      [new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff, 0xff, 0x00, 0x01])],
      "corrupt.xlsx",
    );
    await expect(parseFile(corruptXlsx)).rejects.toThrow();

    // CSV with NUL byte
    const binaryCsv = new File(
      [new Uint8Array([0x41, 0x2c, 0x00, 0x42])],
      "binary.csv",
    );
    await expect(parseFile(binaryCsv)).rejects.toThrow("binary or NUL bytes");

    // UTF-16LE BOM CSV
    const utf16Csv = new File(
      [new Uint8Array([0xff, 0xfe, 0x41, 0x00])],
      "utf16.csv",
    );
    await expect(parseFile(utf16Csv)).rejects.toThrow("Unsupported CSV encoding");
  });

  test("enforces file size, decompression bomb, worksheet, row, column, cell, and cell-length limits", async () => {
    const bigFile = new File(["a,b\n1,2"], "big.csv");
    await expect(
      parseFile(bigFile, { limits: { maxFileSizeBytes: 3 } }),
    ).rejects.toThrow("File exceeds");

    // Decompression bomb test: small compressed XLSX whose uncompressed XML exceeds custom limit
    const validXlsx = await makeXlsxFile([
      ["Name", "Notes"],
      ["Alice", "A".repeat(500)],
    ]);
    await expect(
      validateSpreadsheetFile(validXlsx, { maxUncompressedBytes: 200 }),
    ).rejects.toThrow("uncompressed size exceeds");

    // Worksheet limit
    await expect(
      validateSpreadsheetFile(validXlsx, { maxWorksheets: 0 }),
    ).rejects.toThrow("too many worksheets");

    // Row limit
    const rowCsv = new File(["Name\nA\nB\nC"], "rows.csv");
    await expect(
      parseFile(rowCsv, { limits: { maxRows: 2 } }),
    ).rejects.toThrow("maximum row limit");

    // Column limit
    const colCsv = new File(["A,B,C,D\n1,2,3,4"], "cols.csv");
    await expect(
      parseFile(colCsv, { limits: { maxColumns: 3 } }),
    ).rejects.toThrow("maximum column limit");

    // Total cell limit
    const cellCsv = new File(["A,B\n1,2\n3,4"], "cells.csv");
    await expect(
      parseFile(cellCsv, { limits: { maxCells: 4 } }),
    ).rejects.toThrow("maximum cell limit");

    // Individual cell length limit
    const longCellCsv = new File(["Name\n" + "x".repeat(50)], "longcell.csv");
    await expect(
      parseFile(longCellCsv, { limits: { maxCellLength: 20 } }),
    ).rejects.toThrow("exceeds maximum length");
  });

  test("handles duplicate headers deterministically without losing data", async () => {
    const csv = "Email,Full Name *,Email\na@test.com,Alice,b@test.com\n";
    const file = new File([csv], "dup-headers.csv", { type: "text/csv" });
    const rows = await parseFile(file);
    expect(rows).toEqual([
      {
        Email: "a@test.com",
        "Full Name *": "Alice",
        "Email (2)": "b@test.com",
      },
    ]);
  });

  test("preserves numeric, date, and Unicode/Tamil text values", async () => {
    const sampleDate = new Date(Date.UTC(2026, 5, 15));
    const xlsxFile = await makeXlsxFile([
      ["Full Name *", "City", "Deal Value", "Follow Up"],
      ["அருண் குமார்", "கோயம்புத்தூர்", 12500.5, sampleDate],
    ]);

    const rows = await parseFile(xlsxFile);
    expect(rows.length).toBe(1);
    expect(rows[0]["Full Name *"]).toBe("அருண் குமார்");
    expect(rows[0]["City"]).toBe("கோயம்புத்தூர்");
    expect(rows[0]["Deal Value"]).toBe(12500.5);
    expect(rows[0]["Follow Up"]).toBeInstanceOf(Date);
  });

  test("treats formula-containing cells as inert data and protects CSV exports from formula injection", async () => {
    // Formula strings in CSV are parsed as plain strings, never executed
    const csvWithFormula = 'Name,Formula\nAlice,"=1+1"\n';
    const parsed = await parseFile(
      new File([csvWithFormula], "formula.csv", { type: "text/csv" }),
    );
    expect(parsed).toEqual([{ Name: "Alice", Formula: "=1+1" }]);

    // Formula cell in XLSX returns cached data value without executing formula
    const xlsxWithFormulaBytes = zipSync({
      "[Content_Types].xml": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      ),
      "_rels/.rels": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      ),
      "xl/workbook.xml": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Leads" sheetId="1" r:id="rId1"/></sheets></workbook>',
      ),
      "xl/worksheets/sheet1.xml": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Name</t></is></c><c r="B1" t="inlineStr"><is><t>Total</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Alice</t></is></c><c r="B2"><f>1+1</f><v>2</v></c></row></sheetData></worksheet>',
      ),
    });
    const parsedXlsx = await parseFile(
      new File([new Uint8Array(xlsxWithFormulaBytes)], "formula.xlsx"),
    );
    expect(parsedXlsx).toEqual([{ Name: "Alice", Total: 2 }]);

    // CSV formula injection sanitization
    expect(sanitizeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(sanitizeCsvCell("+1234")).toBe("'+1234");
    expect(sanitizeCsvCell("-1+1")).toBe("'-1+1");
    expect(sanitizeCsvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(sanitizeCsvCell("\t=1")).toBe("'\t=1");
    expect(sanitizeCsvCell("\r=1")).toBe("'\r=1");

    // Legitimate numbers, booleans, and Dates remain unprefixed
    expect(sanitizeCsvCell(-42.5)).toBe(-42.5);
    expect(sanitizeCsvCell(5000)).toBe(5000);
    expect(sanitizeCsvCell(true)).toBe(true);
    const dt = new Date("2026-01-01T00:00:00.000Z");
    expect(sanitizeCsvCell(dt)).toBe(dt);

    // escapeCsvValue for reports export
    expect(escapeCsvValue('=HYPERLINK("http://evil.com")')).toBe(
      '"\'=HYPERLINK(""http://evil.com"")"',
    );
    expect(escapeCsvValue(1200)).toBe("1200");
  });

  test("prevents prototype pollution from prototype-sensitive header names", async () => {
    const csv = "__proto__,constructor,prototype,Full Name *,Email *\npolluted,x,y,Safe User,safe@acme.com\n";
    const file = new File([csv], "proto.csv", { type: "text/csv" });
    const rows = await parseFile(file);

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
    expect(rows).toEqual([
      { "Full Name *": "Safe User", "Email *": "safe@acme.com" },
    ]);
  });

  test("exports CSV and XLSX templates & failed rows with formula injection protection and round-trips", async () => {
    const { downloads } = installBrowserShims();
    await downloadSampleTemplate("csv");
    await downloadSampleTemplate("xlsx");
    await downloadFailedRows(
      [{ Email: "=evil()", ErrorReason: "Invalid email", Count: 1 }],
      "csv",
    );
    await downloadFailedRows(
      [{ Email: "bad@test", ErrorReason: "Duplicate", Count: 2 }],
      "xlsx",
    );
    await downloadFailedRows([], "csv"); // no-op for empty array

    expect(downloads.map((d) => d.filename)).toEqual([
      "lead_import_template.csv",
      "lead_import_template.xlsx",
      "failed_leads_import.csv",
      "failed_leads_import.xlsx",
    ]);

    // Verify CSV failed rows output neutralized `=evil()`
    const failedCsvBlob = downloads[2].blob;
    expect(failedCsvBlob).toBeDefined();
    const failedCsvText = await failedCsvBlob!.text();
    expect(failedCsvText).toContain("'=evil()");

    // Verify XLSX template round-trip
    const xlsxBlob = downloads[1].blob;
    expect(xlsxBlob).toBeDefined();
    const roundTripFile = new File([xlsxBlob!], "lead_import_template.xlsx");
    const roundTripRows = await parseFile(roundTripFile);
    expect(roundTripRows.length).toBe(2);
    expect(roundTripRows[0]["Full Name *"]).toBe("Mohan");
    expect(roundTripRows[1]["Full Name *"]).toBe("Gowtham");
  });

  test("supports cancellation via AbortSignal", async () => {
    const controller = new AbortController();
    controller.abort();
    const file = new File(["Name\nAlice"], "cancel.csv", { type: "text/csv" });
    await expect(
      parseFile(file, { signal: controller.signal }),
    ).rejects.toThrow("cancelled");
  });
});
