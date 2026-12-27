export type Currency = "VND" | "USD" | "CNY";

export type CostCategory =
  | "raw_material"
  | "processing"
  | "shipping"
  | "warehousing";

export type QuoteLanguage = "vi" | "vi-zh";

export type ProfitFormula = "markup" | "margin";

export type ShippingMode = "per_unit" | "per_batch";

export type WarehousingMode = "duration" | "fixed_percent";

export type AiProvider = "gemini" | "groq" | "openai" | "openrouter";

export interface DynamicModelOption {
  id: string;
  label: string;
}

export type ProviderApiKeys = Record<AiProvider, string>;
export type ProviderSelectedModels = Record<AiProvider, string>;
export type ProviderModelCache = Record<AiProvider, DynamicModelOption[]>;

export interface ExchangeRates {
  USD: number; // 1 USD -> VND
  CNY: number; // 1 CNY -> VND
}

export interface AppSettings {
  provider: AiProvider;
  apiKeys: ProviderApiKeys;
  selectedModels: ProviderSelectedModels;
  discoveredModels: ProviderModelCache;
  exchangeRates: ExchangeRates;
  ratesUpdatedAt?: string;
  ratesSource?: string;
  quoteCurrency: Currency;
  language: QuoteLanguage;
}

export interface CostItem {
  id: string;
  name: string;
  category: CostCategory;
  unit: string;
  quantity: number;
  unit_price: number;
  currency: Currency;
  wastage_percent: number;
  shipping_mode?: ShippingMode;
  warehousing_mode?: WarehousingMode;
  notes?: string;
}

export interface ExtractedCostDraft {
  id: string;
  selected: boolean;
  name: string;
  category: CostCategory;
  unit: string;
  quantity: number;
  unit_price: number;
  currency: Currency;
  wastage_percent: number;
}

export type PricingTerm = "EXW" | "FOB";

export type FinishingType = "regular" | "swatch";

export interface SimulationParams {
  moq: number;
  formula: ProfitFormula;
  targetProfitPercent: number;
  vatPercent: 0 | 8 | 10;
  discountPercent: number;
  pricingTerm: PricingTerm;
  finishingType: FinishingType;
  swatchSurchargePercent: number;
}

export interface QuoteCustomerInfo {
  companyName: string;
  contactPerson: string;
  quoteNo: string;
  quoteDate: string; // Ngày tính giá
  validUntil: string; // Hiệu lực 15 ngày
  paymentTerms: string;
  deliveryTerms: string;
  productCode: string; // Mã sản phẩm
  companyCode: string; // Mã công ty
  productName: string; // Tên sản phẩm (Vải Satin, Linen, Plain...)
  productNameZh: string;
  yarnSpec: string; // Quy cách sợi
  fabricComposition: string; // Thành phần vải
  fabricWidth: string; // Khổ vải (tách riêng với khối lượng)
  fabricWeight: string; // Khối lượng / Trọng lượng vải (GSM)
  finishingDetails: string; // Mô tả hậu chỉnh lý (giặt nhuộm, cầm màu...)
  productSpec: string; // Quy cách tổng hợp
  productUnit: string; // ĐVT (Mét, Cuộn, Yard, Kg...)
  notes: string;
  senderCompany: string;
  senderContact: string;
}

export interface CategoryBreakdown {
  category: CostCategory;
  batchAmount: number;
  unitAmount: number;
  percent: number;
}

export interface CostingSummary {
  moq: number;
  currency: Currency;
  pricingTerm: PricingTerm;
  finishingType: FinishingType;
  swatchSurchargeBatch: number;
  swatchSurchargeUnit: number;
  breakdown: Record<CostCategory, CategoryBreakdown>;
  totalBatchCost: number;
  unitCost: number;
  exwUnitCost: number;
  fobUnitCost: number;
  exwUnitSellPrice: number;
  fobUnitSellPrice: number;
  baseUnitSellPrice: number;
  discountUnitAmount: number;
  netUnitSellPrice: number;
  subtotalBeforeVat: number;
  vatAmount: number;
  grandTotal: number;
  netProfitBatch: number;
  netProfitUnit: number;
  actualMarginPercent: number;
  actualMarkupPercent: number;
}

/**
 * Strictly customer-facing line item for Word/Excel/PDF quotation output.
 * Never contains internal cost, wastage, depreciation, or profit margin fields.
 */
export interface CustomerQuoteLineItem {
  index: number;
  productCode: string;
  companyCode: string;
  name: string;
  yarnSpec: string;
  fabricComposition: string;
  fabricWidth: string;
  fabricWeight: string;
  finishingLabel: string;
  pricingTerm: PricingTerm;
  spec: string;
  unit: string;
  quantity: number;
  exwUnitPrice: number;
  fobUnitPrice: number;
  unitPrice: number;
  totalPrice: number;
  quoteDate: string;
  validUntil: string;
  note: string;
}

/**
 * Sanitized payload passed to Word (.docx) & Excel Sheet 2 generators.
 * Guarantees internal costing data is completely isolated from customer deliverables.
 */
export interface SanitizedQuotePayload {
  language: QuoteLanguage;
  currency: Currency;
  pricingTerm: PricingTerm;
  finishingType: FinishingType;
  customerName: string;
  contactPerson: string;
  quoteNo: string;
  quoteDate: string;
  validUntil: string;
  paymentTerms: string;
  deliveryTerms: string;
  senderCompany: string;
  senderContact: string;
  notes: string;
  items: CustomerQuoteLineItem[];
  subtotal: number;
  vatPercent: number;
  vatAmount: number;
  grandTotal: number;
}

export type DocxColumnField =
  | "index"
  | "name"
  | "spec"
  | "unit"
  | "quantity"
  | "unitPrice"
  | "totalPrice"
  | "note"
  | "ignore";

export interface DocxColumnMapping {
  colIndex: number;
  headerText: string;
  mappedField: DocxColumnField;
}

export interface DocxTemplateAnalysis {
  mode: "placeholder" | "auto-adapt";
  detectedPlaceholders: string[];
  tableIndex: number;
  headerRowIndex: number;
  sampleRowIndex: number;
  columns: DocxColumnMapping[];
}

export interface StoredDocxTemplate {
  id: string;
  fileName: string;
  fileSize: number;
  uploadedAt: string;
  arrayBuffer: ArrayBuffer;
  analysis: DocxTemplateAnalysis;
}

export interface MasterCostRecord {
  id: string;
  name: string;
  category: CostCategory;
  unit: string;
  unit_price: number;
  currency: Currency;
  wastage_percent: number;
  shipping_mode?: ShippingMode;
  warehousing_mode?: WarehousingMode;
  updatedAt: string;
}

export interface SavedQuoteRecord {
  id: string;
  title: string;
  savedAt: string;
  quoteCurrency: Currency;
  language: QuoteLanguage;
  items: CostItem[];
  simulation: SimulationParams;
  customer: QuoteCustomerInfo;
  grandTotal: number;
  unitSellPrice: number;
}
