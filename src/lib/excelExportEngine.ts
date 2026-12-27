import * as XLSX from "xlsx";
import type {
  CostCategory,
  CostItem,
  CostingSummary,
  Currency,
  ExchangeRates,
  QuoteCustomerInfo,
  SanitizedQuotePayload,
  SimulationParams,
} from "@/types";
import { formatDateVN } from "./format";

const CATEGORY_LABELS: Record<CostCategory, string> = {
  raw_material: "1. Giá sợi (Nguyên liệu)",
  processing: "2. Dệt, Nhuộm & Hóa chất / Phụ liệu",
  shipping: "3. Vận chuyển & Logistics (FOB)",
  warehousing: "4. Khấu hao máy móc & Lưu kho",
};

function currencyRateFormula(
  currencyCell: string,
  targetCurrency: Currency,
  usdCell: string,
  cnyCell: string
): string {
  const toVnd = `IF(${currencyCell}="USD",${usdCell},IF(${currencyCell}="CNY",${cnyCell},1))`;
  if (targetCurrency === "VND") return toVnd;
  if (targetCurrency === "USD") return `(${toVnd}/${usdCell})`;
  return `(${toVnd}/${cnyCell})`;
}

export interface ExportExcelOptions {
  items: CostItem[];
  simulation: SimulationParams;
  summary: CostingSummary;
  rates: ExchangeRates;
  customer: QuoteCustomerInfo;
  sanitizedQuote: SanitizedQuotePayload;
}

/**
 * Generates a 2-sheet Textile Costing & Quotation Excel (.xlsx) workbook:
 * - Sheet 1 (Chiet_Tinh_Gia_Von): Full internal landed cost sheet with live Excel formulas
 *   (yarn, weaving/dyeing/chemicals, Swatch surcharge, machinery depreciation, FOB shipping, EXW vs FOB sell prices).
 * - Sheet 2 (Bao_Gia_Khach_Hang): Customer quotation with exact textile columns:
 *   Mã SP, Mã công ty, Tên sản phẩm, Quy cách sợi, Thành phần vải, Trọng lượng,
 *   Hậu chỉnh lý (Regular/Swatch), Điều kiện giá (EXW/FOB), Đơn giá EXW/FOB, Thành tiền, Ngày tính giá, Hiệu lực 15 ngày.
 */
export function generateInternalAndQuoteExcel(options: ExportExcelOptions): Blob {
  const { items, simulation, summary, rates, customer, sanitizedQuote } = options;
  const wb = XLSX.utils.book_new();
  const targetCur = summary.currency;
  const moneyFmt = targetCur === "VND" ? "#,##0" : "#,##0.00";
  const pctFmt = "0.0%";

  // =========================================================================
  // SHEET 1: CHIẾT TÍNH GIÁ VỐN NGÀNH VẢI (NỘI BỘ - GIỮ CÔNG THỨC EXCEL)
  // =========================================================================
  const finishingModeLabel =
    simulation.finishingType === "swatch"
      ? `Swatch (+${simulation.swatchSurchargePercent}% hậu chỉnh lý)`
      : "Regular (Tiêu chuẩn)";

  const ws1Data: (string | number | { f: string })[][] = [
    ["BẢNG CHIẾT TÍNH GIÁ THÀNH VẢI & MÔ PHỎNG LỢI NHUẬN (NỘI BỘ)"],
    [
      `Mã SP: ${customer.productCode || "-"} | Mã CTY: ${customer.companyCode || "-"} | Sản phẩm: ${customer.productName || "-"} | Sợi: ${customer.yarnSpec || "-"} | TP: ${customer.fabricComposition || "-"} | Trọng lượng: ${customer.fabricWeight || "-"}`,
    ],
    [
      `Hậu chỉnh lý: ${finishingModeLabel}${customer.finishingDetails ? ` (${customer.finishingDetails})` : ""} | Điều kiện giá: ${simulation.pricingTerm} | Ngày tính giá: ${formatDateVN(customer.quoteDate)} | Hiệu lực 15 ngày đến: ${formatDateVN(customer.validUntil)}`,
    ],
    [],
    ["THAM SỐ CHUNG", "Giá trị", "", "TỶ GIÁ & CHÍNH SÁCH", "Giá trị"],
    ["Số lượng đặt hàng (MOQ)", simulation.moq, "", "1 USD -> VND", rates.USD],
    ["Tiền tệ báo giá", targetCur, "", "1 CNY -> VND", rates.CNY],
    [
      "Công thức lãi",
      simulation.formula === "markup" ? "Markup" : "Margin",
      "",
      "% Lợi nhuận mục tiêu",
      simulation.targetProfitPercent / 100,
    ],
    [
      "% Chiết khấu KH",
      simulation.discountPercent / 100,
      "",
      "% Thuế VAT",
      simulation.vatPercent / 100,
    ],
    [
      "Điều kiện giá đang áp dụng",
      simulation.pricingTerm,
      "",
      "% Phụ phí Swatch (Hậu chỉnh lý)",
      simulation.finishingType === "swatch"
        ? simulation.swatchSurchargePercent / 100
        : 0,
    ],
    [],
    [
      "Nhóm chi phí",
      "Hạng mục đầu vào",
      "ĐVT",
      "Định mức / SL",
      "Đơn giá gốc",
      "Tiền tệ",
      "Hao hụt (%)",
      "Chế độ tính",
      `Chi phí / 1 ${customer.productUnit || "ĐVT"} (${targetCur})`,
      `Tổng chi phí cả lô (${targetCur})`,
    ],
  ];

  // Excel 1-based row references:
  // MOQ = B6, USD = E6, CNY = E7, Profit% = E8, Discount% = B9, VAT% = E9, Term = B10, Swatch% = E10
  // Table header = Row 12, Data starts at Row 13
  const dataStartRow = 13;

  const nonWarehousing = items.filter((i) => i.category !== "warehousing");
  const warehousingItems = items.filter((i) => i.category === "warehousing");
  const orderedItems = [...nonWarehousing, ...warehousingItems];
  const nonWhEndRow = dataStartRow + nonWarehousing.length - 1;

  const shippingRowNumbers: number[] = [];
  const processingRowNumbers: number[] = [];

  orderedItems.forEach((item, idx) => {
    const r = dataStartRow + idx;
    const rateExpr = currencyRateFormula(`F${r}`, targetCur, "$E$6", "$E$7");

    let modeLabel = "Theo 1 ĐVT";
    let unitFormula = "";
    let batchFormula = "";

    if (item.category === "raw_material") {
      modeLabel = "Định mức × Giá × (1+Hao hụt)";
      unitFormula = `D${r}*E${r}*(1+G${r}/100)*${rateExpr}`;
      batchFormula = `I${r}*$B$6`;
    } else if (item.category === "processing") {
      processingRowNumbers.push(r);
      modeLabel = "Dệt/Nhuộm/Hóa chất × (1+Swatch%)";
      unitFormula = `D${r}*E${r}*(1+$E$10)*${rateExpr}`;
      batchFormula = `I${r}*$B$6`;
    } else if (item.category === "shipping") {
      shippingRowNumbers.push(r);
      if (item.shipping_mode === "per_unit") {
        modeLabel = "FOB — Theo từng ĐVT";
        unitFormula = `D${r}*E${r}*${rateExpr}`;
        batchFormula = `I${r}*$B$6`;
      } else {
        modeLabel = "FOB — Cả lô ÷ MOQ";
        batchFormula = `D${r}*E${r}*${rateExpr}`;
        unitFormula = `J${r}/$B$6`;
      }
    } else {
      if (item.warehousing_mode === "fixed_percent") {
        modeLabel = "Khấu hao / QL (% cố định)";
        const baseSumRef =
          nonWarehousing.length > 0
            ? `SUM($J$${dataStartRow}:$J$${nonWhEndRow})`
            : "0";
        batchFormula = `${baseSumRef}*(E${r}/100)`;
        unitFormula = `J${r}/$B$6`;
      } else {
        modeLabel = "Khấu hao / Lưu kho × Thời gian ÷ MOQ";
        batchFormula = `D${r}*E${r}*${rateExpr}`;
        unitFormula = `J${r}/$B$6`;
      }
    }

    ws1Data.push([
      CATEGORY_LABELS[item.category],
      item.name,
      item.unit,
      item.quantity,
      item.unit_price,
      item.currency,
      item.wastage_percent,
      modeLabel,
      { f: unitFormula },
      { f: batchFormula },
    ]);
  });

  const dataEndRow = dataStartRow + Math.max(0, orderedItems.length - 1);
  const fobCostRow = orderedItems.length > 0 ? dataEndRow + 1 : dataStartRow;
  const exwCostRow = fobCostRow + 1;
  const activeCostRow = exwCostRow + 1;

  const shippingSumI =
    shippingRowNumbers.length > 0
      ? shippingRowNumbers.map((r) => `I${r}`).join("+")
      : "0";
  const shippingSumJ =
    shippingRowNumbers.length > 0
      ? shippingRowNumbers.map((r) => `J${r}`).join("+")
      : "0";

  if (orderedItems.length > 0) {
    ws1Data.push([
      "TỔNG GIÁ VỐN FOB (Đã gồm vận chuyển)",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      { f: `SUM(I${dataStartRow}:I${dataEndRow})` },
      { f: `SUM(J${dataStartRow}:J${dataEndRow})` },
    ]);
    ws1Data.push([
      "TỔNG GIÁ VỐN EXW (Tại xưởng — chưa gồm vận chuyển)",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      { f: `I${fobCostRow}-(${shippingSumI})` },
      { f: `J${fobCostRow}-(${shippingSumJ})` },
    ]);
  } else {
    ws1Data.push(["TỔNG GIÁ VỐN FOB (Đã gồm vận chuyển)", "", "", "", "", "", "", "", 0, 0]);
    ws1Data.push(["TỔNG GIÁ VỐN EXW (Tại xưởng)", "", "", "", "", "", "", "", 0, 0]);
  }

  ws1Data.push([
    `GIÁ VỐN ÁP DỤNG (${simulation.pricingTerm})`,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: `IF($B$10="EXW",I${exwCostRow},I${fobCostRow})` },
    { f: `IF($B$10="EXW",J${exwCostRow},J${fobCostRow})` },
  ]);

  ws1Data.push([]);

  const summaryStart = activeCostRow + 2;
  const sellExwRow = summaryStart;
  const sellFobRow = summaryStart + 1;
  const netSellRow = summaryStart + 2;
  const vatRow = summaryStart + 3;
  const grandTotalRow = summaryStart + 4;
  const netProfitRow = summaryStart + 5;
  const netMarginRow = summaryStart + 6;

  const sellFormula = (costCell: string) =>
    simulation.formula === "markup"
      ? `${costCell}*(1+$E$8)*(1-$B$9)`
      : `(${costCell}/(1-$E$8))*(1-$B$9)`;

  ws1Data.push([
    "Đơn giá bán đề xuất EXW (sau CK, chưa VAT)",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: sellFormula(`I${exwCostRow}`) },
    { f: `I${sellExwRow}*$B$6` },
  ]);
  ws1Data.push([
    "Đơn giá bán đề xuất FOB (sau CK, chưa VAT)",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: sellFormula(`I${fobCostRow}`) },
    { f: `I${sellFobRow}*$B$6` },
  ]);
  ws1Data.push([
    `Đơn giá & Doanh thu áp dụng (${simulation.pricingTerm}, chưa VAT)`,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: `IF($B$10="EXW",I${sellExwRow},I${sellFobRow})` },
    { f: `I${netSellRow}*$B$6` },
  ]);
  ws1Data.push([
    "Thuế VAT",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: `J${netSellRow}*$E$9` },
  ]);
  ws1Data.push([
    "TỔNG THANH TOÁN (ĐÃ GỒM VAT)",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: `J${netSellRow}+J${vatRow}` },
  ]);
  ws1Data.push([
    "LỢI NHUẬN RÒNG DỰ KIẾN",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: `I${netSellRow}-I${activeCostRow}` },
    { f: `J${netSellRow}-J${activeCostRow}` },
  ]);
  ws1Data.push([
    "Biên lợi nhuận thực tế (Net Margin %)",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: `IF(J${netSellRow}>0,J${netProfitRow}/J${netSellRow},0)` },
  ]);

  const ws1 = XLSX.utils.aoa_to_sheet(ws1Data);
  ws1["!cols"] = [
    { wch: 36 },
    { wch: 30 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
    { wch: 10 },
    { wch: 12 },
    { wch: 30 },
    { wch: 20 },
    { wch: 22 },
  ];

  if (ws1["E8"]) ws1["E8"].z = pctFmt;
  if (ws1["B9"]) ws1["B9"].z = pctFmt;
  if (ws1["E9"]) ws1["E9"].z = pctFmt;
  if (ws1["E10"]) ws1["E10"].z = pctFmt;
  if (ws1[`J${netMarginRow}`]) ws1[`J${netMarginRow}`].z = pctFmt;

  for (let r = dataStartRow; r <= grandTotalRow + 2; r++) {
    if (ws1[`E${r}`] && typeof ws1[`E${r}`].v === "number") ws1[`E${r}`].z = "#,##0.##";
    if (ws1[`I${r}`]) ws1[`I${r}`].z = moneyFmt;
    if (ws1[`J${r}`] && r !== netMarginRow) ws1[`J${r}`].z = moneyFmt;
  }

  XLSX.utils.book_append_sheet(wb, ws1, "Chiet_Tinh_Gia_Von");

  // =========================================================================
  // SHEET 2: BẢNG BÁO GIÁ VẢI GỬI KHÁCH HÀNG (ĐẦY ĐỦ CỘT NGÀNH VẢI)
  // =========================================================================
  const isBilingual = sanitizedQuote.language === "vi-zh";
  const ws2Data: (string | number | { f: string })[][] = [
    [sanitizedQuote.senderCompany || "SMARTQUOTE TEXTILE"],
    [sanitizedQuote.senderContact || ""],
    [],
    [isBilingual ? "BẢNG BÁO GIÁ VẢI / 面料报价单" : "BẢNG BÁO GIÁ VẢI"],
    [
      isBilingual ? "Kính gửi / 致:" : "Kính gửi:",
      sanitizedQuote.customerName || "Quý Khách hàng",
      "",
      isBilingual ? "Số báo giá / 报价单号:" : "Số báo giá:",
      sanitizedQuote.quoteNo || "-",
      "",
      isBilingual ? "Điều kiện giá / 贸易条款:" : "Điều kiện giá:",
      sanitizedQuote.pricingTerm,
    ],
    [
      isBilingual ? "Người liên hệ / 联系人:" : "Người liên hệ:",
      sanitizedQuote.contactPerson || "-",
      "",
      isBilingual ? "Ngày tính giá / 报价日期:" : "Ngày tính giá:",
      formatDateVN(sanitizedQuote.quoteDate),
      "",
      isBilingual ? "Hiệu lực (15 ngày) / 有效期:" : "Hiệu lực (15 ngày):",
      formatDateVN(sanitizedQuote.validUntil),
    ],
    [
      isBilingual ? "Thanh toán / 付款条件:" : "Thanh toán:",
      sanitizedQuote.paymentTerms || "-",
      "",
      isBilingual ? "Giao hàng / 交货条件:" : "Giao hàng:",
      sanitizedQuote.deliveryTerms || "-",
    ],
    [],
    isBilingual
      ? [
          "STT / 序号",
          "Mã sản phẩm / 产品编号",
          "Mã công ty / 公司编号",
          "Tên sản phẩm / 品名",
          "Quy cách sợi / 纱支规格",
          "Thành phần vải / 成分",
          "Trọng lượng / 克重",
          "Hậu chỉnh lý / 后整理",
          "Điều kiện giá (EXW/FOB)",
          "ĐVT / 单位",
          "Số lượng / 数量",
          `Đơn giá EXW (${targetCur})`,
          `Đơn giá FOB (${targetCur})`,
          `Thành tiền (${targetCur}) / 金额`,
          "Ngày tính giá / 报价日期",
          "Hiệu lực (15 ngày) / 有效期",
          "Ghi chú / 备注",
        ]
      : [
          "STT",
          "Mã sản phẩm",
          "Mã công ty",
          "Tên sản phẩm",
          "Quy cách sợi",
          "Thành phần vải",
          "Trọng lượng vải",
          "Hậu chỉnh lý (Regular/Swatch)",
          "Điều kiện giá (EXW/FOB)",
          "ĐVT",
          "Số lượng",
          `Đơn giá EXW (${targetCur})`,
          `Đơn giá FOB (${targetCur})`,
          `Thành tiền (${targetCur})`,
          "Ngày tính giá",
          "Hiệu lực (15 ngày)",
          "Ghi chú",
        ],
  ];

  // Header is Row 9, Data starts at Row 10
  // Columns: A=STT, B=Mã SP, C=Mã CTY, D=Tên SP, E=Quy cách sợi, F=Thành phần, G=Trọng lượng,
  // H=Hậu chỉnh lý, I=EXW/FOB, J=ĐVT, K=Số lượng, L=Đơn giá EXW, M=Đơn giá FOB, N=Thành tiền,
  // O=Ngày tính giá, P=Hiệu lực 15 ngày, Q=Ghi chú
  const qStartRow = 10;
  sanitizedQuote.items.forEach((item, idx) => {
    const r = qStartRow + idx;
    ws2Data.push([
      item.index,
      item.productCode,
      item.companyCode,
      item.name,
      item.yarnSpec,
      item.fabricComposition,
      item.fabricWeight,
      item.finishingLabel,
      item.pricingTerm,
      item.unit,
      item.quantity,
      item.exwUnitPrice,
      item.fobUnitPrice,
      { f: `IF(I${r}="EXW",K${r}*L${r},K${r}*M${r})` },
      formatDateVN(item.quoteDate),
      formatDateVN(item.validUntil),
      item.note,
    ]);
  });

  const qEndRow = qStartRow + sanitizedQuote.items.length - 1;
  const qSubRow = qEndRow + 1;
  const qVatRow = qEndRow + 2;
  const qTotalRow = qEndRow + 3;

  ws2Data.push([
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    isBilingual ? "Cộng tiền hàng / 小计" : "Cộng tiền hàng",
    { f: `SUM(N${qStartRow}:N${qEndRow})` },
    "",
    "",
    "",
  ]);
  ws2Data.push([
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    isBilingual
      ? `Thuế VAT (${sanitizedQuote.vatPercent}%) / 增值税`
      : `Thuế VAT (${sanitizedQuote.vatPercent}%)`,
    { f: `N${qSubRow}*${sanitizedQuote.vatPercent / 100}` },
    "",
    "",
    "",
  ]);
  ws2Data.push([
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    isBilingual
      ? `Tổng thanh toán (${targetCur}) / 总计`
      : `Tổng thanh toán (${targetCur})`,
    { f: `N${qSubRow}+N${qVatRow}` },
    "",
    "",
    "",
  ]);

  const ws2 = XLSX.utils.aoa_to_sheet(ws2Data);
  ws2["!cols"] = [
    { wch: 8 },  // A: STT
    { wch: 16 }, // B: Mã sản phẩm
    { wch: 16 }, // C: Mã công ty
    { wch: 24 }, // D: Tên sản phẩm
    { wch: 24 }, // E: Quy cách sợi
    { wch: 24 }, // F: Thành phần vải
    { wch: 15 }, // G: Trọng lượng vải
    { wch: 28 }, // H: Hậu chỉnh lý
    { wch: 16 }, // I: EXW / FOB
    { wch: 10 }, // J: ĐVT
    { wch: 12 }, // K: Số lượng
    { wch: 18 }, // L: Đơn giá EXW
    { wch: 18 }, // M: Đơn giá FOB
    { wch: 20 }, // N: Thành tiền
    { wch: 15 }, // O: Ngày tính giá
    { wch: 16 }, // P: Hiệu lực 15 ngày
    { wch: 24 }, // Q: Ghi chú
  ];

  for (let r = qStartRow; r <= qTotalRow; r++) {
    if (ws2[`K${r}`]) ws2[`K${r}`].z = "#,##0";
    if (ws2[`L${r}`] && typeof ws2[`L${r}`].v === "number") ws2[`L${r}`].z = moneyFmt;
    if (ws2[`M${r}`] && typeof ws2[`M${r}`].v === "number") ws2[`M${r}`].z = moneyFmt;
    if (ws2[`N${r}`]) ws2[`N${r}`].z = moneyFmt;
  }

  XLSX.utils.book_append_sheet(wb, ws2, "Bao_Gia_Khach_Hang");

  const wbOut = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Blob([wbOut], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
