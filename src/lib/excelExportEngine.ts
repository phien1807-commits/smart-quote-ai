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
  raw_material: "1. Nguyên vật liệu thô",
  processing: "2. Gia công & Thành phẩm",
  shipping: "3. Vận chuyển & Logistics",
  warehousing: "4. Lưu kho & Quản lý chung",
};

function currencyRateFormula(
  currencyCell: string,
  targetCurrency: Currency,
  usdCell: string,
  cnyCell: string
): string {
  // Converts 1 unit of currencyCell to targetCurrency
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
 * Generates a 2-sheet Excel (.xlsx) workbook in-browser:
 * - Sheet 1: Internal Landed Cost Breakdown with live Excel formulas (SUM, multiplication, currency conversion)
 * - Sheet 2: Clean Customer Quotation (no internal costs or margins)
 */
export function generateInternalAndQuoteExcel(options: ExportExcelOptions): Blob {
  const { items, simulation, summary, rates, customer, sanitizedQuote } = options;
  const wb = XLSX.utils.book_new();
  const targetCur = summary.currency;

  // =========================================================================
  // SHEET 1: CHIẾT TÍNH GIÁ VỐN NỘI BỘ (GIỮ NGUYÊN CÔNG THỨC EXCEL)
  // =========================================================================
  const ws1Data: (string | number | { f: string })[][] = [
    ["BẢNG CHIẾT TÍNH GIÁ THÀNH & MÔ PHỎNG LỢI NHUẬN (NỘI BỘ)"],
    [`Sản phẩm: ${customer.productName || "Chưa đặt tên"} | Khách hàng: ${customer.companyName || "-"} | Số BG: ${customer.quoteNo || "-"}`],
    [],
    ["THAM SỐ CHUNG", "Giá trị", "", "TỶ GIÁ QUY ĐỔI", "VND"],
    ["Số lượng đặt hàng (MOQ)", simulation.moq, "", "1 USD -> VND", rates.USD],
    ["Tiền tệ báo giá", targetCur, "", "1 CNY -> VND", rates.CNY],
    ["Công thức lãi", simulation.formula === "markup" ? "Markup" : "Margin", "", "% Lợi nhuận mục tiêu", simulation.targetProfitPercent / 100],
    ["% Chiết khấu KH", simulation.discountPercent / 100, "", "% Thuế VAT", simulation.vatPercent / 100],
    [],
    [
      "Nhóm chi phí",
      "Hạng mục",
      "ĐVT",
      "Định mức / SL",
      "Đơn giá gốc",
      "Tiền tệ",
      "Hao hụt (%)",
      "Chế độ tính",
      `Chi phí / 1 SP (${targetCur})`,
      `Tổng chi phí cả lô (${targetCur})`,
    ],
  ];

  // Row indices (1-based in Excel):
  // MOQ = B5, USD = E5, CNY = E6, Profit% = E7, Discount% = B8, VAT% = E8
  // Table header = Row 10, Data starts at Row 11
  const dataStartRow = 11;

  // Sort items by category so warehousing fixed_percent can reference subtotal of non-warehousing rows cleanly
  const nonWarehousing = items.filter((i) => i.category !== "warehousing");
  const warehousingItems = items.filter((i) => i.category === "warehousing");
  const orderedItems = [...nonWarehousing, ...warehousingItems];

  const nonWhEndRow = dataStartRow + nonWarehousing.length - 1;

  orderedItems.forEach((item, idx) => {
    const r = dataStartRow + idx;
    const rateExpr = currencyRateFormula(`F${r}`, targetCur, "$E$5", "$E$6");

    let modeLabel = "Theo 1 SP";
    let unitFormula = "";
    let batchFormula = "";

    if (item.category === "raw_material") {
      modeLabel = "Định mức × Giá × (1+Hao hụt)";
      unitFormula = `D${r}*E${r}*(1+G${r}/100)*${rateExpr}`;
      batchFormula = `I${r}*$B$5`;
    } else if (item.category === "processing") {
      modeLabel = "Theo 1 SP";
      unitFormula = `D${r}*E${r}*${rateExpr}`;
      batchFormula = `I${r}*$B$5`;
    } else if (item.category === "shipping") {
      if (item.shipping_mode === "per_unit") {
        modeLabel = "Theo từng SP";
        unitFormula = `D${r}*E${r}*${rateExpr}`;
        batchFormula = `I${r}*$B$5`;
      } else {
        modeLabel = "Cả lô / MOQ";
        batchFormula = `D${r}*E${r}*${rateExpr}`;
        unitFormula = `J${r}/$B$5`;
      }
    } else {
      // warehousing
      if (item.warehousing_mode === "fixed_percent") {
        modeLabel = "% Chi phí cố định";
        const baseSumRef =
          nonWarehousing.length > 0
            ? `SUM($J$${dataStartRow}:$J$${nonWhEndRow})`
            : "0";
        batchFormula = `${baseSumRef}*(E${r}/100)`;
        unitFormula = `J${r}/$B$5`;
      } else {
        modeLabel = "Phí × Thời gian / MOQ";
        batchFormula = `D${r}*E${r}*${rateExpr}`;
        unitFormula = `J${r}/$B$5`;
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
  const totalCostRow = orderedItems.length > 0 ? dataEndRow + 1 : dataStartRow;

  if (orderedItems.length > 0) {
    ws1Data.push([
      "TỔNG GIÁ VỐN (LANDED COST)",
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
  } else {
    ws1Data.push(["TỔNG GIÁ VỐN (LANDED COST)", "", "", "", "", "", "", "", 0, 0]);
  }

  ws1Data.push([]);

  const summaryStart = totalCostRow + 2;
  const sellUnitBeforeDiscRow = summaryStart;
  const netSellUnitRow = summaryStart + 1;
  const subtotalBatchRow = summaryStart + 2;
  const vatRow = summaryStart + 3;
  const grandTotalRow = summaryStart + 4;
  const netProfitRow = summaryStart + 5;
  const netMarginRow = summaryStart + 6;

  const unitSellFormula =
    simulation.formula === "markup"
      ? `I${totalCostRow}*(1+$E$7)`
      : `I${totalCostRow}/(1-$E$7)`;

  ws1Data.push([
    "Đơn giá bán đề xuất (trước chiết khấu)",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: unitSellFormula },
    { f: `I${sellUnitBeforeDiscRow}*$B$5` },
  ]);
  ws1Data.push([
    "Đơn giá bán thực tế (sau chiết khấu, chưa VAT)",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: `I${sellUnitBeforeDiscRow}*(1-$B$8)` },
    { f: `I${netSellUnitRow}*$B$5` },
  ]);
  ws1Data.push([
    "Tổng doanh thu chưa VAT",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    { f: `J${netSellUnitRow}` },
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
    { f: `J${subtotalBatchRow}*$E$8` },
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
    { f: `J${subtotalBatchRow}+J${vatRow}` },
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
    { f: `I${netSellUnitRow}-I${totalCostRow}` },
    { f: `J${subtotalBatchRow}-J${totalCostRow}` },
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
    { f: `IF(J${subtotalBatchRow}>0,J${netProfitRow}/J${subtotalBatchRow},0)` },
  ]);

  const ws1 = XLSX.utils.aoa_to_sheet(ws1Data);
  ws1["!cols"] = [
    { wch: 28 },
    { wch: 30 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
    { wch: 10 },
    { wch: 12 },
    { wch: 24 },
    { wch: 20 },
    { wch: 22 },
  ];

  // Apply number formats
  const moneyFmt = targetCur === "VND" ? "#,##0" : "#,##0.00";
  const pctFmt = "0.0%";
  if (ws1["E7"]) ws1["E7"].z = pctFmt;
  if (ws1["B8"]) ws1["B8"].z = pctFmt;
  if (ws1["E8"]) ws1["E8"].z = pctFmt;
  if (ws1[`J${netMarginRow}`]) ws1[`J${netMarginRow}`].z = pctFmt;

  for (let r = dataStartRow; r <= grandTotalRow + 2; r++) {
    if (ws1[`E${r}`] && typeof ws1[`E${r}`].v === "number") ws1[`E${r}`].z = "#,##0.##";
    if (ws1[`I${r}`]) ws1[`I${r}`].z = moneyFmt;
    if (ws1[`J${r}`] && r !== netMarginRow) ws1[`J${r}`].z = moneyFmt;
  }

  XLSX.utils.book_append_sheet(wb, ws1, "Chiet_Tinh_Gia_Von");

  // =========================================================================
  // SHEET 2: BẢNG BÁO GIÁ GỬI KHÁCH HÀNG (ĐỘC LẬP, KHÔNG CHỨA GIÁ VỐN)
  // =========================================================================
  const isBilingual = sanitizedQuote.language === "vi-zh";
  const ws2Data: (string | number | { f: string })[][] = [
    [sanitizedQuote.senderCompany || "SMARTQUOTE ENTERPRISE"],
    [sanitizedQuote.senderContact || ""],
    [],
    [isBilingual ? "BẢNG BÁO GIÁ / 报价单" : "BẢNG BÁO GIÁ"],
    [
      isBilingual ? "Kính gửi / 致:" : "Kính gửi:",
      sanitizedQuote.customerName || "Quý Khách hàng",
      "",
      isBilingual ? "Số báo giá / 报价单号:" : "Số báo giá:",
      sanitizedQuote.quoteNo || "-",
    ],
    [
      isBilingual ? "Người liên hệ / 联系人:" : "Người liên hệ:",
      sanitizedQuote.contactPerson || "-",
      "",
      isBilingual ? "Ngày / 日期:" : "Ngày:",
      formatDateVN(sanitizedQuote.quoteDate),
    ],
    [
      isBilingual ? "Thanh toán / 付款条件:" : "Thanh toán:",
      sanitizedQuote.paymentTerms || "-",
      "",
      isBilingual ? "Hiệu lực / 有效期:" : "Hiệu lực:",
      formatDateVN(sanitizedQuote.validUntil),
    ],
    [
      isBilingual ? "Giao hàng / 交货条件:" : "Giao hàng:",
      sanitizedQuote.deliveryTerms || "-",
    ],
    [],
    isBilingual
      ? [
          "STT / 序号",
          "Tên sản phẩm / 品名",
          "Quy cách / 规格",
          "ĐVT / 单位",
          "Số lượng / 数量",
          `Đơn giá (${targetCur}) / 单价`,
          `Thành tiền (${targetCur}) / 金额`,
          "Ghi chú / 备注",
        ]
      : [
          "STT",
          "Tên sản phẩm",
          "Quy cách",
          "ĐVT",
          "Số lượng",
          `Đơn giá (${targetCur})`,
          `Thành tiền (${targetCur})`,
          "Ghi chú",
        ],
  ];

  const qStartRow = 11;
  sanitizedQuote.items.forEach((item, idx) => {
    const r = qStartRow + idx;
    ws2Data.push([
      item.index,
      item.name,
      item.spec,
      item.unit,
      item.quantity,
      item.unitPrice,
      { f: `E${r}*F${r}` },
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
    isBilingual ? "Cộng tiền hàng / 小计" : "Cộng tiền hàng",
    { f: `SUM(G${qStartRow}:G${qEndRow})` },
    "",
  ]);
  ws2Data.push([
    "",
    "",
    "",
    "",
    "",
    isBilingual
      ? `Thuế VAT (${sanitizedQuote.vatPercent}%) / 增值税`
      : `Thuế VAT (${sanitizedQuote.vatPercent}%)`,
    { f: `G${qSubRow}*${sanitizedQuote.vatPercent / 100}` },
    "",
  ]);
  ws2Data.push([
    "",
    "",
    "",
    "",
    "",
    isBilingual
      ? `Tổng thanh toán (${targetCur}) / 总计`
      : `Tổng thanh toán (${targetCur})`,
    { f: `G${qSubRow}+G${qVatRow}` },
    "",
  ]);

  const ws2 = XLSX.utils.aoa_to_sheet(ws2Data);
  ws2["!cols"] = [
    { wch: 12 },
    { wch: 36 },
    { wch: 24 },
    { wch: 12 },
    { wch: 14 },
    { wch: 22 },
    { wch: 22 },
    { wch: 24 },
  ];

  for (let r = qStartRow; r <= qTotalRow; r++) {
    if (ws2[`E${r}`]) ws2[`E${r}`].z = "#,##0";
    if (ws2[`F${r}`] && typeof ws2[`F${r}`].v === "number") ws2[`F${r}`].z = moneyFmt;
    if (ws2[`G${r}`]) ws2[`G${r}`].z = moneyFmt;
  }

  XLSX.utils.book_append_sheet(wb, ws2, "Bao_Gia_Khach_Hang");

  const wbOut = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Blob([wbOut], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
