import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { ProjectTaxBasis } from "@prisma/client";
import { buildQuotationDuplicatePayload } from "../../features/quotations/utils/quotation-duplicate";
import {
  formatProjectDescriptionFromStructuredQuotation,
  hasProjectCommercialChanged,
} from "../../lib/server/crm/lifecycle-rules";
import { computeProjectFinancials } from "../../lib/server/crm/project-financials";
import {
  allocatePaiseDeterministically,
  filterActiveScopeSections,
  normalizeQuotationStructure,
  quotationFormSchema,
  quotationProjectTotals,
} from "../../shared/validations/quotation";

const singleProject = {
  id: "proj-1",
  name: "Vijayanth Developers",
  description: "Real Estate & Construction.",
  amount: 25000,
  services: [
    {
      id: "svc-1",
      name: "Company Profile",
      description: "Home, About Us, management,\ncompany history and business overview.",
    },
    {
      id: "svc-2",
      name: "Business & Projects",
      description: "Real estate services, ongoing and completed projects.",
    },
  ],
};

const secondProject = {
  id: "proj-2",
  name: "Vijayanth Cosmic Powers",
  description: "Solar, Wind Mill & Power Sales.",
  amount: 20000,
  services: [
    { id: "svc-3", name: "Company Profile", description: "Renewable energy business overview." },
    { id: "svc-4", name: "Energy Services", description: "Solar plants, wind energy and power sales." },
  ],
};

const commonScope = {
  enabled: true,
  sections: [
    {
      id: "sec-1",
      title: "Website Features",
      items: [
        { id: "item-1", title: "Admin Dashboard", description: "Manage projects, images and website content." },
        { id: "item-2", title: "Responsive Design", description: "Mobile, tablet and desktop compatibility." },
      ],
    },
    {
      id: "sec-2",
      title: "Data Security",
      items: [
        { id: "item-3", title: "Secure Access", description: "Authenticated admin access and protected routes." },
      ],
    },
  ],
};

test.describe("Dynamic Single & Multi-Project Quotation System", () => {
  test("validates single-project quotation without Additional Scope", () => {
    const parsed = quotationFormSchema.safeParse({
      customerCompany: "Vijayanth Developers",
      client: "Vijayanth Developers",
      projectTitle: "",
      projectDescription: "",
      quotationDate: "2026-12-23",
      validTill: "",
      projects: [singleProject],
      commonScope: { enabled: false, sections: [] },
      discount: 0,
      tax: 0,
    });
    expect(parsed.success).toBe(true);
    const totals = quotationProjectTotals([singleProject], 0, 0);
    expect(totals.subtotal).toBe(BigInt(2500000));
    expect(totals.total).toBe(BigInt(2500000));
    expect(filterActiveScopeSections({ enabled: false, sections: commonScope.sections })).toEqual([]);
  });

  test("validates multi-project quotation with Common Scope and requires quotation title", () => {
    const missingTitle = quotationFormSchema.safeParse({
      customerCompany: "Vijayanth Developers & Vijayanth Cosmic Powers Pvt. Ltd.",
      projectTitle: "",
      quotationDate: "2026-12-23",
      validTill: "",
      projects: [singleProject, secondProject],
      commonScope,
      discount: 0,
      tax: 0,
    });
    expect(missingTitle.success).toBe(false);

    const valid = quotationFormSchema.safeParse({
      customerCompany: "Vijayanth Developers & Vijayanth Cosmic Powers Pvt. Ltd.",
      projectTitle: "Corporate Website Development",
      projectDescription: "Web presence for both group companies.",
      quotationDate: "2026-12-23",
      validTill: "2027-01-31",
      projects: [singleProject, secondProject],
      commonScope,
      discount: 0,
      tax: 0,
    });
    expect(valid.success).toBe(true);

    const totals = quotationProjectTotals([singleProject, secondProject], 0, 0);
    expect(totals.total).toBe(BigInt(4500000)); // ₹45,000.00
    expect(totals.allocations[0].finalAmount).toBe(25000);
    expect(totals.allocations[1].finalAmount).toBe(20000);
  });

  test("allocates discount and tax deterministically so sum equals final quotation total exactly", () => {
    // Odd amounts that create fractional paise remainders
    const projects = [
      { id: "a", amount: 10000 },
      { id: "b", amount: 10000 },
      { id: "c", amount: 10000 },
    ];
    const totals = quotationProjectTotals(projects, 100, 50);
    const sumFinal = totals.allocations.reduce((s, a) => s + a.finalPaise, BigInt(0));
    expect(sumFinal).toBe(totals.total);
    expect(totals.allocations.reduce((s, a) => s + a.discountPaise, BigInt(0))).toBe(BigInt(10000));
    expect(totals.allocations.reduce((s, a) => s + a.taxPaise, BigInt(0))).toBe(BigInt(5000));

    // Direct largest-remainder determinism check
    expect(allocatePaiseDeterministically(BigInt(100), [BigInt(1), BigInt(1), BigInt(1)])).toEqual([
      BigInt(34),
      BigInt(33),
      BigInt(33),
    ]);
  });

  test("normalizes legacy flat-item quotations into single-project structure without data loss", () => {
    const normalized = normalizeQuotationStructure({
      id: "legacy-1",
      projectTitle: "Legacy Website",
      projectDescription: "Historical scope.",
      dealId: "deal-legacy",
      dealStage: "PROPOSAL",
      amountValue: 18000,
      items: [
        { name: "Design", description: "UI design", quantity: 1, price: 8000 },
        { name: "Build", description: "Frontend", quantity: 1, price: 10000 },
      ],
    });
    expect(normalized.isLegacy).toBe(true);
    expect(normalized.projects).toHaveLength(1);
    expect(normalized.projects[0].name).toBe("Legacy Website");
    expect(normalized.projects[0].amount).toBe(18000);
    expect(normalized.projects[0].services).toHaveLength(2);
    expect(normalized.commonScope.enabled).toBe(false);
  });

  test("detects commercial changes per project for independent negotiation and lock guards", () => {
    expect(hasProjectCommercialChanged(singleProject, { ...singleProject })).toBe(false);
    expect(hasProjectCommercialChanged(singleProject, { ...singleProject, amount: 22000 })).toBe(true);
    expect(
      hasProjectCommercialChanged(singleProject, {
        ...singleProject,
        services: [...singleProject.services, { id: "s-new", name: "SEO", description: "On-page SEO" }],
      })
    ).toBe(true);
  });

  test("formats structured project description snapshot with services and Common Scope", () => {
    const description = formatProjectDescriptionFromStructuredQuotation(
      secondProject,
      commonScope,
      "Common Scope"
    );
    expect(description).toContain("Solar, Wind Mill & Power Sales.");
    expect(description).toContain("• Company Profile — Renewable energy business overview.");
    expect(description).toContain("• Energy Services — Solar plants, wind energy and power sales.");
    expect(description).toContain("Common Scope:");
    expect(description).toContain("Website Features:");
    expect(description).toContain("• Admin Dashboard — Manage projects, images and website content.");
    expect(description).toContain("Data Security:");
  });

  test("partial acceptance financial example: ₹45k quote, ₹25k WON, ₹20k LOST, ₹10k paid → ₹15k outstanding", () => {
    const projectAFinancials = computeProjectFinancials({
      contractValue: "25000.00",
      taxBasis: ProjectTaxBasis.EXCLUSIVE_OF_TAX,
      currency: "INR",
      invoices: [
        {
          id: "inv-a",
          status: "PARTIALLY_PAID",
          totalAmount: "25000.00",
          amount: "25000.00",
          taxableAmount: "25000.00",
          cgstAmount: "0.00",
          sgstAmount: "0.00",
          igstAmount: "0.00",
          otherTaxAmount: "0.00",
          payments: [{ id: "pay-a1", amount: "10000.00", status: "SUCCESS", reversedAt: null }],
          paymentAllocations: [],
        },
      ],
      receipts: [{ id: "pay-a1", amount: "10000.00", status: "SUCCESS", reversedAt: null }],
      allocationRows: [],
    });

    expect(projectAFinancials.contractValue).toBe("25000.00");
    expect(projectAFinancials.receivedAmount).toBe("10000.00");
    expect(projectAFinancials.outstandingAmount).toBe("15000.00");
    expect(projectAFinancials.remainingContractAmount).toBe("15000.00");
    expect(projectAFinancials.paymentStatus).toBe("PARTIALLY_PAID");
  });

  test("omits empty or disabled scope sections cleanly", () => {
    expect(
      filterActiveScopeSections({
        enabled: true,
        sections: [
          { id: "s1", title: "   ", items: [{ id: "i1", title: "Item", description: "Desc" }] },
          { id: "s2", title: "Delivery", items: [{ id: "i2", title: "", description: "" }] },
        ],
      })
    ).toEqual([]);
  });

  test("validates internal customerPhone and industry fields", () => {
    const base = {
      customerCompany: "Acme Corp",
      projectTitle: "",
      projectDescription: "",
      quotationDate: "2026-12-24",
      validTill: "",
      projects: [singleProject],
      commonScope: { enabled: false, sections: [] },
      discount: 0,
      tax: 0,
    };

    expect(
      quotationFormSchema.safeParse({
        ...base,
        customerPhone: "+91 98765 43210",
        industry: "Real Estate",
      }).success
    ).toBe(true);

    expect(
      quotationFormSchema.safeParse({
        ...base,
        customerPhone: "",
        industry: "",
      }).success
    ).toBe(true);

    expect(
      quotationFormSchema.safeParse({
        ...base,
        customerPhone: "abc-invalid",
      }).success
    ).toBe(false);

    expect(
      quotationFormSchema.safeParse({
        ...base,
        industry: "x".repeat(151),
      }).success
    ).toBe(false);
  });

  test("preserves customerPhone and industry when duplicating a quotation", () => {
    const payload = buildQuotationDuplicatePayload({
      id: "q-1",
      client: "Acme Corp",
      customerPhone: "+91 98765 43210",
      industry: "Manufacturing",
      amount: "₹25,000.00",
      amountValue: 25000,
      status: "SENT",
      validTill: "",
      validTillValue: null,
      projects: [singleProject],
      commonScope: { enabled: false, sections: [] },
    });

    expect(payload.customerPhone).toBe("+91 98765 43210");
    expect(payload.industry).toBe("Manufacturing");
  });

  test("never renders customerPhone or industry in the client-facing QuotationDocument", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../../features/quotations/components/QuotationDocument.tsx"),
      "utf8"
    );
    expect(source).not.toContain("customerPhone");
    expect(source).not.toContain("quotation.industry");
    expect(source).not.toMatch(/\.industry\b/);
  });
});
