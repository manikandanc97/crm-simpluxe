import { test, expect } from "@playwright/test";
import { decryptField, encryptField, hashField } from "../../lib/server/encryption";

test("requires a field key for writes and rejects unauthenticated ciphertext", () => {
  const previous = process.env.FIELD_ENCRYPTION_KEY;
  try {
    delete process.env.FIELD_ENCRYPTION_KEY;
    expect(() => encryptField("synthetic lead")).toThrow(/not configured/);
    expect(() => hashField("fixture@example.test")).toThrow(/not configured/);

    process.env.FIELD_ENCRYPTION_KEY = "10".repeat(32);
    const encoded = encryptField("synthetic lead")!;
    expect(decryptField(encoded)).toBe("synthetic lead");
    const corrupt = Buffer.from(encoded, "base64");
    corrupt[12] ^= 1;
    expect(() => decryptField(corrupt.toString("base64"))).toThrow(/could not be read/);
    expect(decryptField("historical plain value")).toBe("historical plain value");
  } finally {
    if (previous === undefined) delete process.env.FIELD_ENCRYPTION_KEY;
    else process.env.FIELD_ENCRYPTION_KEY = previous;
  }
});
