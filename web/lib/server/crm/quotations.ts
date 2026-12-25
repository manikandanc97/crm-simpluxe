// Barrel module preserving public API after splitting quotations.ts.
export {
  buildStructuredPayload,
  loadDealStageMap,
  quotationDealScope,
  quotationInclude,
  quotationScope,
  readQuotationInput,
  serializeQuotation,
  writeSchema,
} from "./quotations/serializers";

export {
  generateQuoteNumber,
  quotationWriteData,
  resolveOrCreateQuotationCustomer,
  syncDealFromQuotation,
} from "./quotations/write";
