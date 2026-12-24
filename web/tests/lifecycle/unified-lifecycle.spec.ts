import { expect, test } from "@playwright/test";
import { DealStage, ProjectTaxBasis, QuotationStatus } from "@prisma/client";
import {
  formatProjectDescriptionFromQuotation,
  isDealLockedForQuotationSync,
  resolveDealStageForQuotationAction,
  selectActiveQuotation,
  shouldCreateQuotationRevision,
} from "../../lib/server/crm/lifecycle-rules";
import { computeProjectFinancials } from "../../lib/server/crm/project-financials";
import { legacyQuotationFormSchema, quotationTotals } from "../../shared/validations/quotation";

test.describe("Unified Business Lifecycle Rules", () => {
  test("quotation schema supports quotation-first creation without a dealId", () => {
    const parsed = legacyQuotationFormSchema.safeParse({
      client: "Acme Corp",
      customerEmail: "billing@acme.example",
      customerCompany: "Acme Corporation Pvt Ltd",
      projectTitle: "CRM Implementation",
      projectDescription: "Full CRM rollout with data migration.",
      quotationDate: "2026-12-23",
      validTill: "2027-01-15",
      items: [
        { name: "Discovery & Architecture", description: "Workshops and blueprint", quantity: 1, price: 20000 },
        { name: "Implementation", description: "Setup and UAT", quantity: 1, price: 30000 },
      ],
      discount: 0,
      tax: 0,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const totals = quotationTotals(parsed.data.items, parsed.data.discount, parsed.data.tax);
      expect(totals.total).toBe(BigInt(5000000)); // ₹50,000.00 in paise
    }
  });

  test("deal stage lock prevents overwriting WON or LOST deals", () => {
    expect(isDealLockedForQuotationSync(DealStage.PROPOSAL)).toBe(false);
    expect(isDealLockedForQuotationSync(DealStage.NEGOTIATION)).toBe(false);
    expect(isDealLockedForQuotationSync(DealStage.WON)).toBe(true);
    expect(isDealLockedForQuotationSync(DealStage.LOST)).toBe(true);
  });

  test("quotation actions resolve strictly to PROPOSAL/NEGOTIATION/WON/LOST and never auto-WON", () => {
    expect(resolveDealStageForQuotationAction(DealStage.PROPOSAL, "CREATED")).toBe(DealStage.PROPOSAL);
    expect(resolveDealStageForQuotationAction(DealStage.PROPOSAL, "SENT")).toBe(DealStage.PROPOSAL);
    expect(resolveDealStageForQuotationAction(DealStage.PROPOSAL, "APPROVED")).toBe(DealStage.PROPOSAL);
    expect(resolveDealStageForQuotationAction(DealStage.PROPOSAL, "START_NEGOTIATION")).toBe(DealStage.NEGOTIATION);
    expect(resolveDealStageForQuotationAction(DealStage.NEGOTIATION, "REVISED")).toBe(DealStage.NEGOTIATION);
    expect(resolveDealStageForQuotationAction(DealStage.NEGOTIATION, "SENT")).toBe(DealStage.NEGOTIATION);
    expect(resolveDealStageForQuotationAction(DealStage.WON, "REVISED")).toBe(DealStage.WON);
    expect(resolveDealStageForQuotationAction(DealStage.LOST, "START_NEGOTIATION")).toBe(DealStage.LOST);
  });

  test("revision rule preserves issued quotations and edits drafts in place", () => {
    expect(shouldCreateQuotationRevision(QuotationStatus.DRAFT)).toBe(false);
    expect(shouldCreateQuotationRevision(QuotationStatus.SENT)).toBe(true);
    expect(shouldCreateQuotationRevision(QuotationStatus.VIEWED)).toBe(true);
    expect(shouldCreateQuotationRevision(QuotationStatus.APPROVED)).toBe(true);
  });

  test("active quotation selection prefers APPROVED and ignores REJECTED/EXPIRED stale versions", () => {
    const t1 = "2026-12-01T10:00:00.000Z";
    const t2 = "2026-12-02T10:00:00.000Z";
    const t3 = "2026-12-03T10:00:00.000Z";
    const candidates = [
      { id: "q1", quoteNumber: "QT-0001", status: QuotationStatus.REJECTED, amount: 60000, createdAt: t1, updatedAt: t3 },
      { id: "q2", quoteNumber: "QT-0002", status: QuotationStatus.APPROVED, amount: 45000, createdAt: t1, updatedAt: t2 },
      { id: "q3", quoteNumber: "QT-0003", status: QuotationStatus.DRAFT, amount: 50000, createdAt: t2, updatedAt: t3 },
    ];
    expect(selectActiveQuotation(candidates)?.id).toBe("q2");
    expect(selectActiveQuotation(candidates, "q1")?.id).toBe("q2"); // Rejected explicit ID ignored
    expect(selectActiveQuotation(candidates, "q3")?.id).toBe("q3"); // Valid explicit ID honored
  });

  test("project description snapshot combines description, scope of work, and deliverables", () => {
    const desc = formatProjectDescriptionFromQuotation(
      "End-to-end website redesign.",
      [
        { name: "UI/UX Design", description: "Figma wireframes and prototypes", quantity: 1 },
        { name: "Frontend Build", description: "Responsive Next.js pages", quantity: 2 },
      ]
    );
    expect(desc).toContain("End-to-end website redesign.");
    expect(desc).toContain("Scope & Deliverables:");
    expect(desc).toContain("• UI/UX Design (x1) — Figma wireframes and prototypes");
    expect(desc).toContain("• Frontend Build (x2) — Responsive Next.js pages");
  });

  test("negotiated ₹45,000 contract with ₹20,000 advance and ₹25,000 final settles accurately", () => {
    const afterAdvance = computeProjectFinancials({
      contractValue: "45000.00",
      taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
      currency: "INR",
      invoices: [],
      receipts: [{ id: "pay-1", amount: "20000.00", status: "SUCCESS", reversedAt: null }],
      allocationRows: [],
    });
    expect(afterAdvance.receivedAmount).toBe("20000.00");
    expect(afterAdvance.remainingContractAmount).toBe("25000.00");
    expect(afterAdvance.isSettled).toBe(false);

    const afterFinal = computeProjectFinancials({
      contractValue: "45000.00",
      taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
      currency: "INR",
      invoices: [
        {
          id: "inv-1",
          status: "PAID",
          totalAmount: "45000.00",
          amount: "45000.00",
          taxableAmount: "45000.00",
          cgstAmount: "0.00",
          sgstAmount: "0.00",
          igstAmount: "0.00",
          otherTaxAmount: "0.00",
          payments: [
            { id: "pay-1", amount: "20000.00", status: "SUCCESS", reversedAt: null },
            { id: "pay-2", amount: "25000.00", status: "SUCCESS", reversedAt: null },
          ],
          paymentAllocations: [],
        },
      ],
      receipts: [
        { id: "pay-1", amount: "20000.00", status: "SUCCESS", reversedAt: null },
        { id: "pay-2", amount: "25000.00", status: "SUCCESS", reversedAt: null },
      ],
      allocationRows: [],
    });
    expect(afterFinal.receivedAmount).toBe("45000.00");
    expect(afterFinal.outstandingAmount).toBe("0.00");
    expect(afterFinal.remainingContractAmount).toBe("0.00");
    expect(afterFinal.paymentStatus).toBe("PAID");
    expect(afterFinal.isSettled).toBe(true);
  });

  test("reversed payment is excluded from collected revenue and restores outstanding balance", () => {
    const afterReversal = computeProjectFinancials({
      contractValue: "45000.00",
      taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
      currency: "INR",
      invoices: [
        {
          id: "inv-1",
          status: "PARTIALLY_PAID",
          totalAmount: "45000.00",
          amount: "45000.00",
          taxableAmount: "45000.00",
          cgstAmount: "0.00",
          sgstAmount: "0.00",
          igstAmount: "0.00",
          otherTaxAmount: "0.00",
          payments: [
            { id: "pay-1", amount: "20000.00", status: "SUCCESS", reversedAt: null },
            { id: "pay-2", amount: "25000.00", status: "REFUNDED", reversedAt: new Date("2026-12-23T12:00:00Z") },
          ],
          paymentAllocations: [],
        },
      ],
      receipts: [
        { id: "pay-1", amount: "20000.00", status: "SUCCESS", reversedAt: null },
        { id: "pay-2", amount: "25000.00", status: "REFUNDED", reversedAt: new Date("2026-12-23T12:00:00Z") },
      ],
      allocationRows: [],
    });
    expect(afterReversal.receivedAmount).toBe("20000.00");
    expect(afterReversal.outstandingAmount).toBe("25000.00");
    expect(afterReversal.paymentStatus).toBe("PARTIALLY_PAID");
    expect(afterReversal.isSettled).toBe(false);
  });
});
