import ExcelJS from "exceljs";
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

const GREEN_HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF166534" }, // Xanh lá cây đậm
};

const GREEN_SOFT_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFDCFCE7" }, // Xanh lá nhạt cho dòng tổng
};

const GREEN_MINT_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFF0FDF4" }, // Xanh lá rất nhạt cho thông tin chung
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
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
 * Generates a styled green 2-sheet Textile Quotation & Costing Excel (.xlsx) workbook:
 * - Sheet 1 (Bao_Gia_Khach_Hang): Clean column-based quotation with separate Khổ vải & Khối lượng columns,
 *   Mã vải, Mã công ty, Tên sản phẩm, Quy cách sợi, Thành phần, Hậu chỉnh lý (Regular/Swatch),
 *   EXW/FOB, ĐVT (Mét/Cuộn), Số lượng, Đơn giá EXW/FOB, Thành tiền, Ngày tính giá & Hiệu lực 15 ngày.
 * - Sheet 2 (Chiet_Tinh_Gia_Von): Full internal costing sheet with live Excel formulas.
 */
export async function generateInternalAndQuoteExcel(
  options: ExportExcelOptions
): Promise<Blob> {
  const { items, simulation, summary, rates, customer, sanitizedQuote } = options;
  const wb = new ExcelJS.Workbook();
  wb.creator = "SmartQuote AI";
  wb.created = new Date();

  const targetCur = summary.currency;
  const moneyFmt = targetCur === "VND" ? "#,##0" : "#,##0.00";
  const pctFmt = "0.0%";
  const isBilingual = sanitizedQuote.language === "vi-zh";
  const unitLabel = customer.productUnit.trim() || "Mét";

  // =========================================================================
  // SHEET 1: BẢNG BÁO GIÁ VẢI DẠNG CỘT (GỬI KHÁCH HÀNG — TÔNG XANH LÁ CÂY)
  // =========================================================================
  const wsQuote = wb.addWorksheet("Bao_Gia_Khach_Hang", {
    views: [{ state: "frozen", ySplit: 9 }],
  });

  wsQuote.addRow([sanitizedQuote.senderCompany || "SMARTQUOTE TEXTILE"]);
  wsQuote.getRow(1).font = { name: "Arial", size: 13, bold: true, color: { argb: "FF14532D" } };

  wsQuote.addRow([sanitizedQuote.senderContact || ""]);
  wsQuote.getRow(2).font = { name: "Arial", size: 10, color: { argb: "FF475569" } };

  wsQuote.addRow([]);

  const titleRow = wsQuote.addRow([
    isBilingual ? "BẢNG BÁO GIÁ VẢI / 面料报价单" : "BẢNG BÁO GIÁ VẢI",
  ]);
  titleRow.font = { name: "Arial", size: 15, bold: true, color: { argb: "FF14532D" } };
  wsQuote.mergeCells("A4:R4");
  titleRow.alignment = { horizontal: "center", vertical: "middle" };
  titleRow.height = 28;
  titleRow.getCell(1).fill = GREEN_SOFT_FILL;

  wsQuote.addRow([
    isBilingual ? "Kính gửi / 致:" : "Kính gửi:",
    sanitizedQuote.customerName || "Quý Khách hàng",
    "",
    isBilingual ? "Số báo giá / 报价单号:" : "Số báo giá:",
    sanitizedQuote.quoteNo || "-",
    "",
    isBilingual ? "Điều kiện giá:" : "Điều kiện giá:",
    sanitizedQuote.pricingTerm,
  ]);
  wsQuote.addRow([
    isBilingual ? "Người liên hệ / 联系人:" : "Người liên hệ:",
    sanitizedQuote.contactPerson || "-",
    "",
    isBilingual ? "Ngày tính giá / 报价日期:" : "Ngày tính giá:",
    formatDateVN(sanitizedQuote.quoteDate),
    "",
    isBilingual ? "Hiệu lực (15 ngày):" : "Hiệu lực (15 ngày):",
    formatDateVN(sanitizedQuote.validUntil),
  ]);
  wsQuote.addRow([
    isBilingual ? "Thanh toán:" : "Thanh toán:",
    sanitizedQuote.paymentTerms || "-",
    "",
    isBilingual ? "Giao hàng:" : "Giao hàng:",
    sanitizedQuote.deliveryTerms || "-",
  ]);
  for (let r = 5; r <= 7; r++) {
    const row = wsQuote.getRow(r);
    row.font = { name: "Arial", size: 10, color: { argb: "FF1E293B" } };
    [1, 4, 7].forEach((colIdx) => {
      row.getCell(colIdx).font = { name: "Arial", size: 10, bold: true, color: { argb: "FF14532D" } };
    });
  }

  wsQuote.addRow([]);

  // Row 9: Column Headers (18 clean columns — Khổ vải & Khối lượng separated)
  const quoteHeaders = isBilingual
    ? [
        "STT / 序号",
        "Mã vải / 布号",
        "Mã công ty / 公司编号",
        "Tên sản phẩm / 品名",
        "Quy cách sợi / 纱支",
        "Thành phần / 成分",
        "Khổ vải / 门幅",
        "Khối lượng / 克重",
        "Hậu chỉnh lý / 后整理",
        "Điều kiện giá (EXW/FOB)",
        "ĐVT / 单位",
        "Số lượng / 数量",
        `Đơn giá EXW (${targetCur})`,
        `Đơn giá FOB (${targetCur})`,
        `Thành tiền (${targetCur})`,
        "Ngày tính giá",
        "Hiệu lực (15 ngày)",
        "Ghi chú / 备注",
      ]
    : [
        "STT",
        "Mã vải",
        "Mã công ty",
        "Tên sản phẩm",
        "Quy cách sợi",
        "Thành phần",
        "Khổ vải",
        "Khối lượng (GSM)",
        "Hậu chỉnh lý (Regular/Swatch)",
        "Điều kiện giá (EXW/FOB)",
        "ĐVT (Mét/Cuộn)",
        "Số lượng",
        `Đơn giá EXW (${targetCur})`,
        `Đơn giá FOB (${targetCur})`,
        `Thành tiền (${targetCur})`,
        "Ngày tính giá",
        "Hiệu lực (15 ngày)",
        "Ghi chú",
      ];

  const qHeaderRow = wsQuote.addRow(quoteHeaders);
  qHeaderRow.height = 30;
  qHeaderRow.eachCell((cell) => {
    cell.fill = GREEN_HEADER_FILL;
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = THIN_BORDER;
  });

  // Data starts at Row 10
  // A=STT, B=Mã vải, C=Mã CTY, D=Tên SP, E=Quy cách sợi, F=Thành phần, G=Khổ vải, H=Khối lượng,
  // I=Hậu chỉnh lý, J=EXW/FOB, K=ĐVT, L=Số lượng, M=Đơn giá EXW, N=Đơn giá FOB, O=Thành tiền,
  // P=Ngày tính giá, Q=Hiệu lực 15 ngày, R=Ghi chú
  const qStartRow = 10;
  sanitizedQuote.items.forEach((item, idx) => {
    const r = qStartRow + idx;
    const row = wsQuote.addRow([
      item.index,
      item.productCode,
      item.companyCode,
      item.name,
      item.yarnSpec,
      item.fabricComposition,
      item.fabricWidth,
      item.fabricWeight,
      item.finishingLabel,
      item.pricingTerm,
      item.unit,
      item.quantity,
      item.exwUnitPrice,
      item.fobUnitPrice,
      { formula: `IF(J${r}="EXW",L${r}*M${r},L${r}*N${r})` },
      formatDateVN(item.quoteDate),
      formatDateVN(item.validUntil),
      item.note,
    ]);
    row.height = 24;
    row.eachCell((cell, colNumber) => {
      cell.font = { name: "Arial", size: 10, color: { argb: "FF0F172A" } };
      cell.border = THIN_BORDER;
      if ([1, 10, 11, 16, 17].includes(colNumber)) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if ([12, 13, 14, 15].includes(colNumber)) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
      } else {
        cell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
      }
    });
    row.getCell(12).numFmt = "#,##0";
    row.getCell(13).numFmt = moneyFmt;
    row.getCell(14).numFmt = moneyFmt;
    row.getCell(15).numFmt = moneyFmt;
    row.getCell(15).font = { name: "Arial", size: 10, bold: true, color: { argb: "FF14532D" } };
  });

  const qEndRow = qStartRow + sanitizedQuote.items.length - 1;
  const qSubRow = qEndRow + 1;
  const qVatRow = qEndRow + 2;

  const addQuoteSummaryRow = (
    label: string,
    formula: string,
    highlight = false
  ) => {
    const row = wsQuote.addRow([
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
      "",
      label,
      { formula },
      "",
      "",
      "",
    ]);
    row.height = highlight ? 26 : 22;
    for (let c = 1; c <= 18; c++) {
      const cell = row.getCell(c);
      cell.border = THIN_BORDER;
      if (highlight) cell.fill = GREEN_SOFT_FILL;
    }
    row.getCell(14).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(14).font = {
      name: "Arial",
      size: highlight ? 11 : 10,
      bold: true,
      color: { argb: "FF14532D" },
    };
    row.getCell(15).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(15).numFmt = moneyFmt;
    row.getCell(15).font = {
      name: "Arial",
      size: highlight ? 11 : 10,
      bold: true,
      color: { argb: "FF14532D" },
    };
  };

  addQuoteSummaryRow(
    isBilingual ? "Cộng tiền hàng / 小计" : "Cộng tiền hàng",
    `SUM(O${qStartRow}:O${qEndRow})`
  );
  addQuoteSummaryRow(
    isBilingual
      ? `Thuế VAT (${sanitizedQuote.vatPercent}%) / 增值税`
      : `Thuế VAT (${sanitizedQuote.vatPercent}%)`,
    `O${qSubRow}*${sanitizedQuote.vatPercent / 100}`
  );
  addQuoteSummaryRow(
    isBilingual
      ? `Tổng thanh toán (${targetCur}) / 总计`
      : `Tổng thanh toán (${targetCur})`,
    `O${qSubRow}+O${qVatRow}`,
    true
  );

  wsQuote.columns = [
    { width: 8 },  // A: STT
    { width: 15 }, // B: Mã vải
    { width: 14 }, // C: Mã công ty
    { width: 20 }, // D: Tên sản phẩm
    { width: 26 }, // E: Quy cách sợi
    { width: 22 }, // F: Thành phần
    { width: 13 }, // G: Khổ vải
    { width: 15 }, // H: Khối lượng (GSM)
    { width: 28 }, // I: Hậu chỉnh lý
    { width: 15 }, // J: EXW / FOB
    { width: 14 }, // K: ĐVT
    { width: 12 }, // L: Số lượng
    { width: 17 }, // M: Đơn giá EXW
    { width: 17 }, // N: Đơn giá FOB
    { width: 19 }, // O: Thành tiền
    { width: 14 }, // P: Ngày tính giá
    { width: 16 }, // Q: Hiệu lực 15 ngày
    { width: 24 }, // R: Ghi chú
  ];

  // =========================================================================
  // SHEET 2: CHIẾT TÍNH GIÁ VỐN NỘI BỘ (GIỮ NGUYÊN CÔNG THỨC EXCEL)
  // =========================================================================
  const wsCost = wb.addWorksheet("Chiet_Tinh_Gia_Von", {
    views: [{ state: "frozen", ySplit: 12 }],
  });

  const finishingModeLabel =
    simulation.finishingType === "swatch"
      ? `Swatch (+${simulation.swatchSurchargePercent}% hậu chỉnh lý)`
      : "Regular (Tiêu chuẩn)";

  const cTitleRow = wsCost.addRow([
    "BẢNG CHIẾT TÍNH GIÁ THÀNH VẢI & MÔ PHỎNG LỢI NHUẬN (NỘI BỘ)",
  ]);
  wsCost.mergeCells("A1:J1");
  cTitleRow.height = 28;
  cTitleRow.alignment = { horizontal: "center", vertical: "middle" };
  cTitleRow.getCell(1).fill = GREEN_SOFT_FILL;
  cTitleRow.font = { name: "Arial", size: 13, bold: true, color: { argb: "FF14532D" } };

  wsCost.addRow([
    `Mã vải: ${customer.productCode || "-"} | Mã CTY: ${customer.companyCode || "-"} | Sản phẩm: ${customer.productName || "-"} | Quy cách sợi: ${customer.yarnSpec || "-"} | Thành phần: ${customer.fabricComposition || "-"} | Khổ vải: ${customer.fabricWidth || "-"} | Khối lượng: ${customer.fabricWeight || "-"}`,
  ]);
  wsCost.addRow([
    `Hậu chỉnh lý: ${finishingModeLabel}${customer.finishingDetails ? ` (${customer.finishingDetails})` : ""} | Điều kiện giá: ${simulation.pricingTerm} | ĐVT: ${unitLabel} | Ngày tính giá: ${formatDateVN(customer.quoteDate)} | Hiệu lực 15 ngày: ${formatDateVN(customer.validUntil)}`,
  ]);
  wsCost.getRow(2).font = { name: "Arial", size: 10, color: { argb: "FF334155" } };
  wsCost.getRow(3).font = { name: "Arial", size: 10, color: { argb: "FF334155" } };

  wsCost.addRow([]);

  // Row 5–10: Parameters
  // MOQ = B6, USD = E6, CNY = E7, Profit% = E8, Discount% = B9, VAT% = E9, Term = B10, Swatch% = E10
  const paramHeader = wsCost.addRow([
    "THAM SỐ CHUNG",
    "Giá trị",
    "",
    "TỶ GIÁ & CHÍNH SÁCH",
    "Giá trị",
  ]);
  [1, 2, 4, 5].forEach((c) => {
    const cell = paramHeader.getCell(c);
    cell.fill = GREEN_MINT_FILL;
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF14532D" } };
    cell.border = THIN_BORDER;
  });

  const paramRows: Array<(string | number)[]> = [
    [`Số lượng đặt hàng (MOQ - ${unitLabel})`, simulation.moq, "", "1 USD -> VND", rates.USD],
    ["Tiền tệ báo giá", targetCur, "", "1 CNY -> VND", rates.CNY],
    [
      "Công thức tính lãi",
      simulation.formula === "markup" ? "Markup" : "Margin",
      "",
      "% Lợi nhuận mục tiêu",
      simulation.targetProfitPercent / 100,
    ],
    [
      "% Chiết khấu khách hàng",
      simulation.discountPercent / 100,
      "",
      "% Thuế VAT",
      simulation.vatPercent / 100,
    ],
    [
      "Điều kiện giá áp dụng",
      simulation.pricingTerm,
      "",
      "% Phụ phí Swatch (Hậu chỉnh lý)",
      simulation.finishingType === "swatch"
        ? simulation.swatchSurchargePercent / 100
        : 0,
    ],
  ];

  paramRows.forEach((vals) => {
    const r = wsCost.addRow(vals);
    [1, 2, 4, 5].forEach((c) => {
      const cell = r.getCell(c);
      cell.font = { name: "Arial", size: 10, color: { argb: "FF0F172A" } };
      cell.border = THIN_BORDER;
    });
    r.getCell(2).alignment = { horizontal: "right" };
    r.getCell(5).alignment = { horizontal: "right" };
  });

  wsCost.getCell("B6").numFmt = "#,##0";
  wsCost.getCell("E6").numFmt = "#,##0";
  wsCost.getCell("E7").numFmt = "#,##0";
  wsCost.getCell("E8").numFmt = pctFmt;
  wsCost.getCell("B9").numFmt = pctFmt;
  wsCost.getCell("E9").numFmt = pctFmt;
  wsCost.getCell("E10").numFmt = pctFmt;

  wsCost.addRow([]);

  // Row 12: Costing Table Header
  const costHeaderRow = wsCost.addRow([
    "Nhóm chi phí",
    "Hạng mục đầu vào",
    "ĐVT",
    "Định mức / SL",
    "Đơn giá gốc",
    "Tiền tệ",
    "Hao hụt (%)",
    "Chế độ tính",
    `Chi phí / 1 ${unitLabel} (${targetCur})`,
    `Tổng chi phí cả lô (${targetCur})`,
  ]);
  costHeaderRow.height = 28;
  costHeaderRow.eachCell((cell) => {
    cell.fill = GREEN_HEADER_FILL;
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = THIN_BORDER;
  });

  const dataStartRow = 13;
  const nonWarehousing = items.filter((i) => i.category !== "warehousing");
  const warehousingItems = items.filter((i) => i.category === "warehousing");
  const orderedItems = [...nonWarehousing, ...warehousingItems];
  const nonWhEndRow = dataStartRow + nonWarehousing.length - 1;
  const shippingRowNumbers: number[] = [];

  orderedItems.forEach((item, idx) => {
    const r = dataStartRow + idx;
    const rateExpr = currencyRateFormula(`F${r}`, targetCur, "$E$6", "$E$7");

    let modeLabel = `Theo 1 ${unitLabel}`;
    let unitFormula = "";
    let batchFormula = "";

    if (item.category === "raw_material") {
      modeLabel = "Định mức × Giá × (1+Hao hụt)";
      unitFormula = `D${r}*E${r}*(1+G${r}/100)*${rateExpr}`;
      batchFormula = `I${r}*$B$6`;
    } else if (item.category === "processing") {
      modeLabel = "Dệt/Nhuộm/Hóa chất × (1+Swatch%)";
      unitFormula = `D${r}*E${r}*(1+$E$10)*${rateExpr}`;
      batchFormula = `I${r}*$B$6`;
    } else if (item.category === "shipping") {
      shippingRowNumbers.push(r);
      if (item.shipping_mode === "per_unit") {
        modeLabel = `FOB — Theo từng ${unitLabel}`;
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

    const row = wsCost.addRow([
      CATEGORY_LABELS[item.category],
      item.name,
      item.unit,
      item.quantity,
      item.unit_price,
      item.currency,
      item.wastage_percent,
      modeLabel,
      { formula: unitFormula },
      { formula: batchFormula },
    ]);
    row.height = 22;
    row.eachCell((cell, colNumber) => {
      cell.font = { name: "Arial", size: 10, color: { argb: "FF0F172A" } };
      cell.border = THIN_BORDER;
      if ([3, 6].includes(colNumber)) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if ([4, 5, 7, 9, 10].includes(colNumber)) {
        cell.alignment = { horizontal: "right", vertical: "middle" };
      } else {
        cell.alignment = { horizontal: "left", vertical: "middle" };
      }
    });
    row.getCell(4).numFmt = "#,##0.##";
    row.getCell(5).numFmt = "#,##0.##";
    row.getCell(7).numFmt = "0.#";
    row.getCell(9).numFmt = moneyFmt;
    row.getCell(10).numFmt = moneyFmt;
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

  const addCostTotalRow = (
    label: string,
    unitVal: number | { formula: string },
    batchVal: number | { formula: string },
    highlight = false,
    isPercentBatch = false
  ) => {
    const row = wsCost.addRow([
      label,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      unitVal,
      batchVal,
    ]);
    row.height = highlight ? 24 : 21;
    for (let c = 1; c <= 10; c++) {
      const cell = row.getCell(c);
      cell.border = THIN_BORDER;
      cell.font = {
        name: "Arial",
        size: 10,
        bold: highlight,
        color: { argb: highlight ? "FF14532D" : "FF0F172A" },
      };
      if (highlight) cell.fill = GREEN_SOFT_FILL;
    }
    row.getCell(9).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(10).alignment = { horizontal: "right", vertical: "middle" };
    row.getCell(9).numFmt = moneyFmt;
    row.getCell(10).numFmt = isPercentBatch ? pctFmt : moneyFmt;
    return row.number;
  };

  if (orderedItems.length > 0) {
    addCostTotalRow(
      "TỔNG GIÁ VỐN FOB (Đã gồm vận chuyển)",
      { formula: `SUM(I${dataStartRow}:I${dataEndRow})` },
      { formula: `SUM(J${dataStartRow}:J${dataEndRow})` }
    );
    addCostTotalRow(
      "TỔNG GIÁ VỐN EXW (Tại xưởng — chưa gồm vận chuyển)",
      { formula: `I${fobCostRow}-(${shippingSumI})` },
      { formula: `J${fobCostRow}-(${shippingSumJ})` }
    );
  } else {
    addCostTotalRow("TỔNG GIÁ VỐN FOB (Đã gồm vận chuyển)", 0, 0);
    addCostTotalRow("TỔNG GIÁ VỐN EXW (Tại xưởng)", 0, 0);
  }

  addCostTotalRow(
    `GIÁ VỐN ÁP DỤNG (${simulation.pricingTerm})`,
    { formula: `IF($B$10="EXW",I${exwCostRow},I${fobCostRow})` },
    { formula: `IF($B$10="EXW",J${exwCostRow},J${fobCostRow})` },
    true
  );

  wsCost.addRow([]);

  const sellFormula = (costCell: string) =>
    simulation.formula === "markup"
      ? `${costCell}*(1+$E$8)*(1-$B$9)`
      : `(${costCell}/(1-$E$8))*(1-$B$9)`;

  const sellExwRow = activeCostRow + 2;
  const sellFobRow = sellExwRow + 1;
  const netSellRow = sellFobRow + 1;
  const vatRow = netSellRow + 1;
  const netProfitRow = vatRow + 2;

  addCostTotalRow(
    `Đơn giá bán đề xuất EXW / ${unitLabel} (sau CK, chưa VAT)`,
    { formula: sellFormula(`I${exwCostRow}`) },
    { formula: `I${sellExwRow}*$B$6` }
  );
  addCostTotalRow(
    `Đơn giá bán đề xuất FOB / ${unitLabel} (sau CK, chưa VAT)`,
    { formula: sellFormula(`I${fobCostRow}`) },
    { formula: `I${sellFobRow}*$B$6` }
  );
  addCostTotalRow(
    `Đơn giá & Doanh thu áp dụng (${simulation.pricingTerm}, chưa VAT)`,
    { formula: `IF($B$10="EXW",I${sellExwRow},I${sellFobRow})` },
    { formula: `I${netSellRow}*$B$6` },
    true
  );
  addCostTotalRow(
    "Thuế VAT",
    0,
    { formula: `J${netSellRow}*$E$9` }
  );
  wsCost.getCell(`I${vatRow}`).value = "";

  addCostTotalRow(
    "TỔNG THANH TOÁN (ĐÃ GỒM VAT)",
    0,
    { formula: `J${netSellRow}+J${vatRow}` },
    true
  );
  wsCost.getCell(`I${vatRow + 1}`).value = "";

  addCostTotalRow(
    "LỢI NHUẬN RÒNG DỰ KIẾN",
    { formula: `I${netSellRow}-I${activeCostRow}` },
    { formula: `J${netSellRow}-J${activeCostRow}` },
    true
  );

  addCostTotalRow(
    "Biên lợi nhuận thực tế (Net Margin %)",
    0,
    { formula: `IF(J${netSellRow}>0,J${netProfitRow}/J${netSellRow},0)` },
    false,
    true
  );
  wsCost.getCell(`I${netProfitRow + 1}`).value = "";

  wsCost.columns = [
    { width: 38 },
    { width: 32 },
    { width: 10 },
    { width: 14 },
    { width: 16 },
    { width: 10 },
    { width: 12 },
    { width: 32 },
    { width: 22 },
    { width: 22 },
  ];

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
