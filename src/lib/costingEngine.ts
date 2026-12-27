import type {
  CategoryBreakdown,
  CostCategory,
  CostItem,
  CostingSummary,
  Currency,
  ExchangeRates,
  QuoteCustomerInfo,
  QuoteLanguage,
  SanitizedQuotePayload,
  SimulationParams,
} from "@/types";

export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency,
  rates: ExchangeRates
): number {
  if (!Number.isFinite(amount) || amount === 0) return 0;
  if (from === to) return amount;

  const usdRate = rates.USD > 0 ? rates.USD : 25400;
  const cnyRate = rates.CNY > 0 ? rates.CNY : 3500;

  let amountInVnd = amount;
  if (from === "USD") amountInVnd = amount * usdRate;
  else if (from === "CNY") amountInVnd = amount * cnyRate;

  if (to === "VND") return amountInVnd;
  if (to === "USD") return amountInVnd / usdRate;
  if (to === "CNY") return amountInVnd / cnyRate;
  return amountInVnd;
}

export function calculateItemLineCost(
  item: CostItem,
  moq: number,
  targetCurrency: Currency,
  rates: ExchangeRates,
  baseBatchSubtotalForPercent = 0
): { batchAmount: number; unitAmount: number } {
  const safeMoq = Math.max(1, Number(moq) || 1);
  const qty = Math.max(0, Number(item.quantity) || 0);
  const price = Math.max(0, Number(item.unit_price) || 0);
  const wastage = Math.max(0, Number(item.wastage_percent) || 0);

  if (item.category === "raw_material") {
    const rawUnitOriginal = qty * price * (1 + wastage / 100);
    const unitAmount = convertCurrency(
      rawUnitOriginal,
      item.currency,
      targetCurrency,
      rates
    );
    return {
      unitAmount,
      batchAmount: unitAmount * safeMoq,
    };
  }

  if (item.category === "processing") {
    const procUnitOriginal = qty * price;
    const unitAmount = convertCurrency(
      procUnitOriginal,
      item.currency,
      targetCurrency,
      rates
    );
    return {
      unitAmount,
      batchAmount: unitAmount * safeMoq,
    };
  }

  if (item.category === "shipping") {
    const mode = item.shipping_mode ?? "per_batch";
    const originalTotal = qty * price;
    const converted = convertCurrency(
      originalTotal,
      item.currency,
      targetCurrency,
      rates
    );
    if (mode === "per_unit") {
      return {
        unitAmount: converted,
        batchAmount: converted * safeMoq,
      };
    }
    return {
      batchAmount: converted,
      unitAmount: converted / safeMoq,
    };
  }

  // warehousing & overhead
  const wMode = item.warehousing_mode ?? "duration";
  if (wMode === "fixed_percent") {
    // unit_price represents percentage (e.g. 5 for 5%)
    const batchAmount = baseBatchSubtotalForPercent * (price / 100);
    return {
      batchAmount,
      unitAmount: batchAmount / safeMoq,
    };
  }
  // duration mode: quantity (days/months) * unit_price (fee per day/month) for the batch
  const batchOriginal = qty * price;
  const batchAmount = convertCurrency(
    batchOriginal,
    item.currency,
    targetCurrency,
    rates
  );
  return {
    batchAmount,
    unitAmount: batchAmount / safeMoq,
  };
}

export function calculateCostingSummary(
  items: CostItem[],
  simulation: SimulationParams,
  targetCurrency: Currency,
  rates: ExchangeRates
): CostingSummary {
  const safeMoq = Math.max(1, Math.round(Number(simulation.moq) || 1));
  const pricingTerm = simulation.pricingTerm ?? "FOB";
  const finishingType = simulation.finishingType ?? "regular";
  const swatchPct =
    finishingType === "swatch"
      ? Math.max(0, Number(simulation.swatchSurchargePercent) || 0)
      : 0;

  const totals: Record<CostCategory, { batch: number; unit: number }> = {
    raw_material: { batch: 0, unit: 0 },
    processing: { batch: 0, unit: 0 },
    shipping: { batch: 0, unit: 0 },
    warehousing: { batch: 0, unit: 0 },
  };

  // Pass 1: raw_material (Sợi), processing (Dệt/Nhuộm/Hóa chất/Hậu chỉnh lý), shipping (Vận chuyển FOB)
  for (const item of items) {
    if (item.category === "warehousing") continue;
    const { batchAmount, unitAmount } = calculateItemLineCost(
      item,
      safeMoq,
      targetCurrency,
      rates
    );
    totals[item.category].batch += batchAmount;
    totals[item.category].unit += unitAmount;
  }

  // Swatch surcharge applies on dyeing/finishing (processing) cost
  const swatchSurchargeBatch = totals.processing.batch * (swatchPct / 100);
  const swatchSurchargeUnit = swatchSurchargeBatch / safeMoq;
  totals.processing.batch += swatchSurchargeBatch;
  totals.processing.unit += swatchSurchargeUnit;

  const baseBatchSubtotal =
    totals.raw_material.batch +
    totals.processing.batch +
    (pricingTerm === "FOB" ? totals.shipping.batch : 0);

  // Pass 2: warehousing & machinery depreciation
  for (const item of items) {
    if (item.category !== "warehousing") continue;
    const { batchAmount, unitAmount } = calculateItemLineCost(
      item,
      safeMoq,
      targetCurrency,
      rates,
      baseBatchSubtotal
    );
    totals.warehousing.batch += batchAmount;
    totals.warehousing.unit += unitAmount;
  }

  // Always compute both EXW (factory gate, excluding shipping) and FOB (including shipping)
  const exwBatchCost =
    totals.raw_material.batch +
    totals.processing.batch +
    totals.warehousing.batch;
  const fobBatchCost = exwBatchCost + totals.shipping.batch;

  const totalBatchCost = pricingTerm === "FOB" ? fobBatchCost : exwBatchCost;
  const exwUnitCost = exwBatchCost / safeMoq;
  const fobUnitCost = fobBatchCost / safeMoq;
  const unitCost = totalBatchCost / safeMoq;

  const breakdown = {} as Record<CostCategory, CategoryBreakdown>;
  const categories: CostCategory[] = [
    "raw_material",
    "processing",
    "shipping",
    "warehousing",
  ];
  for (const cat of categories) {
    const includedBatch =
      cat === "shipping" && pricingTerm === "EXW" ? 0 : totals[cat].batch;
    breakdown[cat] = {
      category: cat,
      batchAmount: totals[cat].batch,
      unitAmount: totals[cat].unit,
      percent:
        totalBatchCost > 0 ? (includedBatch / totalBatchCost) * 100 : 0,
    };
  }

  const targetPct = Math.max(
    0,
    Math.min(95, Number(simulation.targetProfitPercent) || 0)
  );
  const discountPct = Math.max(
    0,
    Math.min(90, Number(simulation.discountPercent) || 0)
  );
  const vatPct = simulation.vatPercent;

  const computeNetSellFromCost = (cost: number) => {
    let base = cost;
    if (simulation.formula === "markup") {
      base = cost * (1 + targetPct / 100);
    } else {
      const denom = Math.max(0.05, 1 - targetPct / 100);
      base = cost / denom;
    }
    return Math.max(0, base * (1 - discountPct / 100));
  };

  let baseUnitSellPrice = unitCost;
  if (simulation.formula === "markup") {
    baseUnitSellPrice = unitCost * (1 + targetPct / 100);
  } else {
    const denom = Math.max(0.05, 1 - targetPct / 100);
    baseUnitSellPrice = unitCost / denom;
  }

  const discountUnitAmount = baseUnitSellPrice * (discountPct / 100);
  const netUnitSellPrice = Math.max(0, baseUnitSellPrice - discountUnitAmount);

  const exwUnitSellPrice = computeNetSellFromCost(exwUnitCost);
  const fobUnitSellPrice = computeNetSellFromCost(fobUnitCost);

  const subtotalBeforeVat = netUnitSellPrice * safeMoq;
  const vatAmount = subtotalBeforeVat * (vatPct / 100);
  const grandTotal = subtotalBeforeVat + vatAmount;

  const netProfitBatch = subtotalBeforeVat - totalBatchCost;
  const netProfitUnit = netUnitSellPrice - unitCost;
  const actualMarginPercent =
    subtotalBeforeVat > 0 ? (netProfitBatch / subtotalBeforeVat) * 100 : 0;
  const actualMarkupPercent =
    totalBatchCost > 0 ? (netProfitBatch / totalBatchCost) * 100 : 0;

  return {
    moq: safeMoq,
    currency: targetCurrency,
    pricingTerm,
    finishingType,
    swatchSurchargeBatch,
    swatchSurchargeUnit,
    breakdown,
    totalBatchCost,
    unitCost,
    exwUnitCost,
    fobUnitCost,
    exwUnitSellPrice,
    fobUnitSellPrice,
    baseUnitSellPrice,
    discountUnitAmount,
    netUnitSellPrice,
    subtotalBeforeVat,
    vatAmount,
    grandTotal,
    netProfitBatch,
    netProfitUnit,
    actualMarginPercent,
    actualMarkupPercent,
  };
}

/**
 * Builds a strictly sanitized customer-facing quotation payload.
 * Internal costs, wastage %, depreciation, and profit margins are NEVER included.
 */
export function buildSanitizedQuotePayload(
  customer: QuoteCustomerInfo,
  summary: CostingSummary,
  simulation: SimulationParams,
  language: QuoteLanguage
): SanitizedQuotePayload {
  const displayName =
    language === "vi-zh" && customer.productNameZh.trim()
      ? `${customer.productName.trim()} / ${customer.productNameZh.trim()}`
      : customer.productName.trim() || "Vải thành phẩm";

  const roundPrice = (v: number) =>
    summary.currency === "VND" ? Math.round(v) : Number(v.toFixed(2));

  const roundedUnitPrice = roundPrice(summary.netUnitSellPrice);
  const roundedExw = roundPrice(summary.exwUnitSellPrice);
  const roundedFob = roundPrice(summary.fobUnitSellPrice);

  const subtotal = roundedUnitPrice * summary.moq;
  const vatAmount =
    summary.currency === "VND"
      ? Math.round(subtotal * (simulation.vatPercent / 100))
      : Number((subtotal * (simulation.vatPercent / 100)).toFixed(2));
  const grandTotal = subtotal + vatAmount;

  const finishingPrefix =
    simulation.finishingType === "swatch" ? "Swatch" : "Regular";
  const finishingLabel = customer.finishingDetails.trim()
    ? `${finishingPrefix} — ${customer.finishingDetails.trim()}`
    : finishingPrefix;

  const combinedSpec = [
    customer.yarnSpec.trim() ? `Sợi: ${customer.yarnSpec.trim()}` : "",
    customer.fabricComposition.trim()
      ? `TP: ${customer.fabricComposition.trim()}`
      : "",
    customer.fabricWidth.trim() ? `Khổ: ${customer.fabricWidth.trim()}` : "",
    customer.fabricWeight.trim() ? customer.fabricWeight.trim() : "",
    finishingLabel,
  ]
    .filter(Boolean)
    .join(" | ");

  return {
    language,
    currency: summary.currency,
    pricingTerm: simulation.pricingTerm,
    finishingType: simulation.finishingType,
    customerName: customer.companyName.trim(),
    contactPerson: customer.contactPerson.trim(),
    quoteNo: customer.quoteNo.trim(),
    quoteDate: customer.quoteDate,
    validUntil: customer.validUntil,
    paymentTerms: customer.paymentTerms.trim(),
    deliveryTerms: customer.deliveryTerms.trim(),
    senderCompany: customer.senderCompany.trim(),
    senderContact: customer.senderContact.trim(),
    notes: customer.notes.trim(),
    items: [
      {
        index: 1,
        productCode: customer.productCode.trim() || "-",
        companyCode: customer.companyCode.trim() || "-",
        name: displayName,
        yarnSpec: customer.yarnSpec.trim() || "-",
        fabricComposition: customer.fabricComposition.trim() || "-",
        fabricWidth: customer.fabricWidth.trim() || "-",
        fabricWeight: customer.fabricWeight.trim() || "-",
        finishingLabel,
        pricingTerm: simulation.pricingTerm,
        spec: combinedSpec || customer.productSpec.trim() || "-",
        unit: customer.productUnit.trim() || "Mét",
        quantity: summary.moq,
        exwUnitPrice: roundedExw,
        fobUnitPrice: roundedFob,
        unitPrice: roundedUnitPrice,
        totalPrice: subtotal,
        quoteDate: customer.quoteDate,
        validUntil: customer.validUntil,
        note: customer.notes.trim() || "",
      },
    ],
    subtotal,
    vatPercent: simulation.vatPercent,
    vatAmount,
    grandTotal,
  };
}
