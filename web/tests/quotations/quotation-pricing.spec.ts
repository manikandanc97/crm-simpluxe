import { expect, test } from "@playwright/test";
import { legacyQuotationFormSchema, lineAmount, quotationTotals } from "../../shared/validations/quotation";

const quotation = {
  dealId: "deal-demo",
  customerCompany: "Example Company",
  client: "Example Company",
  projectTitle: "Website redesign",
  projectDescription: "",
  quotationDate: "2026-12-22",
  validTill: "",
  items: [
    { name: "Discovery", quantity: 3, price: 0.1 },
    { name: "Planning", quantity: 1.25, price: 20.01 },
  ],
  discount: 0.3,
  tax: 4.5,
};

test("prices each service in paise and reconciles the quote total", () => {
  expect(legacyQuotationFormSchema.safeParse(quotation).success).toBe(true);
  expect(lineAmount(quotation.items[0])).toBe(BigInt(30));
  expect(lineAmount({ quantity: 1.5, price: 0.01 })).toBe(BigInt(2));
  expect(quotationTotals(quotation.items, quotation.discount, quotation.tax)).toEqual({
    subtotal: BigInt(2531),
    total: BigInt(2951),
  });
});

test("rejects over-discounts, excess precision, invalid dates, and over-limit quotes", () => {
  for (const input of [
    { ...quotation, discount: 26 },
    { ...quotation, tax: 0.001 },
    { ...quotation, validTill: "2026-12-21" },
    { ...quotation, quotationDate: "2026-02-30" },
    { ...quotation, items: [{ name: "Large project", quantity: 1000, price: 1000000000 }] },
  ]) {
    expect(legacyQuotationFormSchema.safeParse(input).success).toBe(false);
  }
});

