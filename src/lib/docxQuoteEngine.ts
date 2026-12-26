import JSZip from "jszip";
import {
  AlignmentType,
  BorderStyle,
  Document as DocxDocument,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import type {
  CustomerQuoteLineItem,
  DocxColumnField,
  DocxColumnMapping,
  DocxTemplateAnalysis,
  SanitizedQuotePayload,
} from "@/types";
import { formatDateVN, formatMoneyPlain, formatNumber } from "./format";

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

const KNOWN_PLACEHOLDERS = [
  "customer_name",
  "contact_person",
  "quote_no",
  "quote_date",
  "valid_until",
  "payment_terms",
  "delivery_terms",
  "subtotal",
  "vat_percent",
  "vat_amount",
  "grand_total",
  "currency",
  "notes",
  "#items",
  "/items",
];

function getElementsByW(parent: Element | Document, localName: string): Element[] {
  const byNs = parent.getElementsByTagNameNS(W_NS, localName);
  if (byNs.length > 0) return Array.from(byNs);
  return Array.from(parent.getElementsByTagName(`w:${localName}`));
}

function getDirectChildrenByW(parent: Element, localName: string): Element[] {
  return Array.from(parent.childNodes).filter((node): node is Element => {
    if (node.nodeType !== 1) return false;
    const el = node as Element;
    return (
      el.localName === localName ||
      el.nodeName === `w:${localName}` ||
      el.tagName === `w:${localName}`
    );
  });
}

function getElementText(el: Element): string {
  const tNodes = getElementsByW(el, "t");
  return tNodes.map((n) => n.textContent ?? "").join("").trim();
}

function normalizeHeader(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[():：./\\-]/g, " ")
    .trim();
}

function detectColumnField(headerText: string): DocxColumnField {
  const h = normalizeHeader(headerText);
  if (!h) return "ignore";

  if (
    /^(stt|tt|no|item no|số tt|序号|项次|编号)$/.test(h) ||
    h.includes("stt") ||
    h.includes("序号")
  ) {
    return "index";
  }
  if (
    h.includes("thành tiền") ||
    h.includes("tổng tiền") ||
    h.includes("tổng cộng") ||
    h.includes("amount") ||
    h.includes("total") ||
    h.includes("金额") ||
    h.includes("总价") ||
    h.includes("合价")
  ) {
    return "totalPrice";
  }
  if (
    h.includes("đơn giá") ||
    h.includes("giá bán") ||
    h.includes("unit price") ||
    h.includes("price") ||
    h.includes("单价")
  ) {
    return "unitPrice";
  }
  if (
    h.includes("số lượng") ||
    h === "sl" ||
    h.includes("qty") ||
    h.includes("quantity") ||
    h.includes("数量")
  ) {
    return "quantity";
  }
  if (
    h.includes("đvt") ||
    h.includes("đơn vị") ||
    h === "unit" ||
    h.includes("unit") ||
    h.includes("单位")
  ) {
    return "unit";
  }
  if (
    h.includes("quy cách") ||
    h.includes("thông số") ||
    h.includes("kích thước") ||
    h.includes("model") ||
    h.includes("spec") ||
    h.includes("规格") ||
    h.includes("型号") ||
    h.includes("参数")
  ) {
    return "spec";
  }
  if (
    h.includes("ghi chú") ||
    h.includes("note") ||
    h.includes("remark") ||
    h.includes("备注")
  ) {
    return "note";
  }
  if (
    h.includes("tên hàng") ||
    h.includes("tên sản phẩm") ||
    h.includes("sản phẩm") ||
    h.includes("hàng hóa") ||
    h.includes("hạng mục") ||
    h.includes("diễn giải") ||
    h.includes("mô tả") ||
    h.includes("description") ||
    h.includes("product") ||
    h.includes("品名") ||
    h.includes("产品") ||
    h.includes("商品") ||
    h.includes("货物") ||
    h.includes("名称")
  ) {
    return "name";
  }
  return "ignore";
}

function isSummaryRowText(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes("cộng tiền") ||
    lower.includes("tạm tính") ||
    lower.includes("tiền hàng") ||
    lower.includes("thuế") ||
    lower.includes("vat") ||
    lower.includes("tổng cộng") ||
    lower.includes("tổng thanh toán") ||
    lower.includes("subtotal") ||
    lower.includes("grand total") ||
    lower.includes("小计") ||
    lower.includes("增值税") ||
    lower.includes("总计") ||
    lower.includes("合计")
  );
}

/**
 * Analyzes an uploaded .docx company template to detect placeholders or
 * automatically locate the quotation table and map its columns.
 */
export async function analyzeDocxTemplate(
  arrayBuffer: ArrayBuffer
): Promise<DocxTemplateAnalysis> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) {
    throw new Error("Tệp .docx không hợp lệ (thiếu word/document.xml).");
  }
  const xmlStr = await docXmlFile.async("string");
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlStr, "application/xml");

  // Detect placeholders across full paragraph text (handles split runs)
  const allParagraphs = getElementsByW(xmlDoc, "p");
  const fullText = allParagraphs.map((p) => getElementText(p)).join("\n");
  const placeholderRegex = /\{\{\s*([#\/]?[a-zA-Z0-9_]+)\s*\}\}/g;
  const foundSet = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = placeholderRegex.exec(fullText)) !== null) {
    foundSet.add(match[1]);
  }
  const detectedPlaceholders = Array.from(foundSet);
  const hasKnownPlaceholders = detectedPlaceholders.some((p) =>
    KNOWN_PLACEHOLDERS.includes(p)
  );

  // Scan <w:tbl> to find the best quotation item table
  const tables = getElementsByW(xmlDoc, "tbl");
  let bestTableIndex = -1;
  let bestHeaderRowIndex = 0;
  let bestScore = 0;
  let bestColumns: DocxColumnMapping[] = [];

  tables.forEach((tbl, tIdx) => {
    const rows = getDirectChildrenByW(tbl, "tr");
    const maxHeaderScan = Math.min(rows.length, 3);
    for (let rIdx = 0; rIdx < maxHeaderScan; rIdx++) {
      const cells = getDirectChildrenByW(rows[rIdx], "tc");
      if (cells.length < 3) continue;
      const mappings: DocxColumnMapping[] = cells.map((tc, cIdx) => {
        const headerText = getElementText(tc) || `Cột ${cIdx + 1}`;
        return {
          colIndex: cIdx,
          headerText,
          mappedField: detectColumnField(headerText),
        };
      });
      const recognizedCount = mappings.filter(
        (m) => m.mappedField !== "ignore"
      ).length;
      const hasNameOrPrice = mappings.some(
        (m) =>
          m.mappedField === "name" ||
          m.mappedField === "unitPrice" ||
          m.mappedField === "totalPrice"
      );
      const score = recognizedCount * 10 + (hasNameOrPrice ? 15 : 0);
      if (score > bestScore && recognizedCount >= 2) {
        bestScore = score;
        bestTableIndex = tIdx;
        bestHeaderRowIndex = rIdx;
        bestColumns = mappings;
      }
    }
  });

  let sampleRowIndex = bestHeaderRowIndex + 1;
  if (bestTableIndex >= 0) {
    const rows = getDirectChildrenByW(tables[bestTableIndex], "tr");
    if (sampleRowIndex >= rows.length) {
      sampleRowIndex = Math.max(0, rows.length - 1);
    }
  }

  return {
    mode: hasKnownPlaceholders ? "placeholder" : "auto-adapt",
    detectedPlaceholders,
    tableIndex: bestTableIndex,
    headerRowIndex: bestHeaderRowIndex,
    sampleRowIndex,
    columns: bestColumns,
  };
}

/**
 * Ensures bilingual font preservation (<w:rFonts>) on a run's <w:rPr>:
 * Keeps original Latin/Vietnamese font (or falls back to Times New Roman)
 * and enforces Microsoft YaHei / SimSun for East Asian (CJK) characters.
 */
function ensureBilingualRunProps(
  xmlDoc: Document,
  sourceRPr: Element | null,
  hasChinese: boolean
): Element {
  const rPr = sourceRPr
    ? (sourceRPr.cloneNode(true) as Element)
    : xmlDoc.createElementNS(W_NS, "w:rPr");

  let rFonts = getDirectChildrenByW(rPr, "rFonts")[0];
  if (!rFonts) {
    rFonts = xmlDoc.createElementNS(W_NS, "w:rFonts");
    rPr.insertBefore(rFonts, rPr.firstChild);
  }

  const existingAscii =
    rFonts.getAttribute("w:ascii") ||
    rFonts.getAttributeNS(W_NS, "ascii") ||
    "Times New Roman";
  const existingHAnsi =
    rFonts.getAttribute("w:hAnsi") ||
    rFonts.getAttributeNS(W_NS, "hAnsi") ||
    existingAscii;

  rFonts.setAttribute("w:ascii", existingAscii);
  rFonts.setAttribute("w:hAnsi", existingHAnsi);
  if (hasChinese || !rFonts.getAttribute("w:eastAsia")) {
    rFonts.setAttribute("w:eastAsia", "Microsoft YaHei");
  }

  return rPr;
}

function containsCJK(text: string): boolean {
  return /[\u4e00-\u9fff]/.test(text);
}

/**
 * Safely writes text into a <w:p> while preserving its <w:pPr> and the first run's <w:rPr>,
 * plus enforcing bilingual <w:rFonts> and optional alignment.
 */
function setParagraphTextPreservingStyle(
  xmlDoc: Document,
  paragraph: Element,
  newText: string,
  alignment?: "left" | "center" | "right"
): void {
  const existingRuns = getDirectChildrenByW(paragraph, "r");
  let templateRPr: Element | null = null;
  if (existingRuns.length > 0) {
    templateRPr = getDirectChildrenByW(existingRuns[0], "rPr")[0] ?? null;
  }

  // Ensure <w:pPr> alignment if requested
  if (alignment) {
    let pPr = getDirectChildrenByW(paragraph, "pPr")[0];
    if (!pPr) {
      pPr = xmlDoc.createElementNS(W_NS, "w:pPr");
      paragraph.insertBefore(pPr, paragraph.firstChild);
    }
    let jc = getDirectChildrenByW(pPr, "jc")[0];
    if (!jc) {
      jc = xmlDoc.createElementNS(W_NS, "w:jc");
      pPr.appendChild(jc);
    }
    jc.setAttribute("w:val", alignment);
  }

  // Remove old runs & hyperlinks
  for (const child of Array.from(paragraph.childNodes)) {
    if (child.nodeType === 1) {
      const el = child as Element;
      if (el.localName === "r" || el.localName === "hyperlink") {
        paragraph.removeChild(el);
      }
    }
  }

  // Create clean run with preserved <w:rPr> & bilingual fonts
  const run = xmlDoc.createElementNS(W_NS, "w:r");
  const rPr = ensureBilingualRunProps(xmlDoc, templateRPr, containsCJK(newText));
  run.appendChild(rPr);

  const lines = newText.split("\n");
  lines.forEach((line, idx) => {
    if (idx > 0) {
      const br = xmlDoc.createElementNS(W_NS, "w:br");
      run.appendChild(br);
    }
    const t = xmlDoc.createElementNS(W_NS, "w:t");
    t.setAttribute("xml:space", "preserve");
    t.textContent = line;
    run.appendChild(t);
  });

  paragraph.appendChild(run);
}

function setCellTextPreservingStyle(
  xmlDoc: Document,
  cell: Element,
  newText: string,
  alignment?: "left" | "center" | "right"
): void {
  const paragraphs = getDirectChildrenByW(cell, "p");
  if (paragraphs.length === 0) {
    const p = xmlDoc.createElementNS(W_NS, "w:p");
    cell.appendChild(p);
    setParagraphTextPreservingStyle(xmlDoc, p, newText, alignment);
    return;
  }
  setParagraphTextPreservingStyle(xmlDoc, paragraphs[0], newText, alignment);
  // Remove extra paragraphs in the cell
  for (let i = 1; i < paragraphs.length; i++) {
    cell.removeChild(paragraphs[i]);
  }
}

function getFieldValue(
  item: CustomerQuoteLineItem,
  field: DocxColumnField,
  currency: SanitizedQuotePayload["currency"]
): { text: string; align?: "left" | "center" | "right" } {
  switch (field) {
    case "index":
      return { text: String(item.index), align: "center" };
    case "name":
      return { text: item.name, align: "left" };
    case "spec":
      return { text: item.spec, align: "left" };
    case "unit":
      return { text: item.unit, align: "center" };
    case "quantity":
      return { text: formatNumber(item.quantity, 0), align: "right" };
    case "unitPrice":
      return { text: formatMoneyPlain(item.unitPrice, currency), align: "right" };
    case "totalPrice":
      return {
        text: formatMoneyPlain(item.totalPrice, currency),
        align: "right",
      };
    case "note":
      return { text: item.note, align: "left" };
    case "ignore":
    default:
      return { text: "" };
  }
}

function buildPlaceholderMap(
  payload: SanitizedQuotePayload
): Record<string, string> {
  return {
    customer_name: payload.customerName,
    contact_person: payload.contactPerson,
    quote_no: payload.quoteNo,
    quote_date: formatDateVN(payload.quoteDate),
    valid_until: formatDateVN(payload.validUntil),
    payment_terms: payload.paymentTerms,
    delivery_terms: payload.deliveryTerms,
    sender_company: payload.senderCompany,
    sender_contact: payload.senderContact,
    subtotal: formatMoneyPlain(payload.subtotal, payload.currency),
    vat_percent: String(payload.vatPercent),
    vat_amount: formatMoneyPlain(payload.vatAmount, payload.currency),
    grand_total: formatMoneyPlain(payload.grandTotal, payload.currency),
    currency: payload.currency,
    notes: payload.notes,
  };
}

function replacePlaceholdersInText(
  text: string,
  map: Record<string, string>
): string {
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (full, key) => {
    return key in map ? map[key] : full;
  });
}

function applyModeAPlaceholders(
  xmlDoc: Document,
  payload: SanitizedQuotePayload
): void {
  const globalMap = buildPlaceholderMap(payload);

  // 1. Handle {{#items}} ... {{/items}} inside table rows
  const tables = getElementsByW(xmlDoc, "tbl");
  for (const tbl of tables) {
    const rows = getDirectChildrenByW(tbl, "tr");
    for (const row of rows) {
      const rowText = getElementText(row);
      if (rowText.includes("{{#items}}") || rowText.includes("{{name}}")) {
        for (const item of payload.items) {
          const clonedRow = row.cloneNode(true) as Element;
          const itemMap: Record<string, string> = {
            ...globalMap,
            index: String(item.index),
            stt: String(item.index),
            name: item.name,
            spec: item.spec,
            unit: item.unit,
            quantity: formatNumber(item.quantity, 0),
            unit_price: formatMoneyPlain(item.unitPrice, payload.currency),
            total_price: formatMoneyPlain(item.totalPrice, payload.currency),
            note: item.note,
          };

          const paragraphs = getElementsByW(clonedRow, "p");
          for (const p of paragraphs) {
            const pText = getElementText(p);
            if (!pText.includes("{{")) continue;
            const cleaned = pText
              .replace(/\{\{\s*#items\s*\}\}/g, "")
              .replace(/\{\{\s*\/items\s*\}\}/g, "");
            const replaced = replacePlaceholdersInText(cleaned, itemMap);
            setParagraphTextPreservingStyle(xmlDoc, p, replaced);
          }
          tbl.insertBefore(clonedRow, row);
        }
        tbl.removeChild(row);
      }
    }
  }

  // 2. Replace all remaining top-level placeholders across paragraphs
  const allParagraphs = getElementsByW(xmlDoc, "p");
  for (const p of allParagraphs) {
    const pText = getElementText(p);
    if (!pText.includes("{{")) continue;
    const replaced = replacePlaceholdersInText(pText, globalMap);
    if (replaced !== pText) {
      setParagraphTextPreservingStyle(xmlDoc, p, replaced);
    }
  }
}

function replaceLabeledLine(
  text: string,
  patterns: RegExp[],
  newValue: string
): string | null {
  if (!newValue) return null;
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const prefix = match[1];
      return `${prefix} ${newValue}`;
    }
  }
  return null;
}

function applyModeBAutoAdapt(
  xmlDoc: Document,
  payload: SanitizedQuotePayload,
  analysis: DocxTemplateAnalysis,
  columnOverrides?: DocxColumnMapping[]
): void {
  const columns = columnOverrides ?? analysis.columns;

  // 1. Update general quotation metadata lines (Kính gửi, Ngày, Số báo giá, Hiệu lực...)
  const allParagraphs = getElementsByW(xmlDoc, "p");
  const metadataRules: Array<{ patterns: RegExp[]; value: string }> = [
    {
      patterns: [
        /^((?:Kính gửi|Khách hàng|Công ty|To|Customer|致|客户名称)\s*[:：])/i,
      ],
      value: payload.customerName,
    },
    {
      patterns: [/^((?:Người liên hệ|Liên hệ|Attn|Contact|联系人)\s*[:：])/i],
      value: payload.contactPerson,
    },
    {
      patterns: [/^((?:Số báo giá|Số|Quote No\.?|Quotation No\.?|报价单号)\s*[:：])/i],
      value: payload.quoteNo,
    },
    {
      patterns: [/^((?:Ngày báo giá|Ngày|Date|日期)\s*[:：])/i],
      value: formatDateVN(payload.quoteDate),
    },
    {
      patterns: [/^((?:Hiệu lực|Có hiệu lực đến|Valid until|Validity|有效期)\s*[:：])/i],
      value: formatDateVN(payload.validUntil),
    },
  ];

  for (const p of allParagraphs) {
    const text = getElementText(p);
    if (!text) continue;
    for (const rule of metadataRules) {
      const updated = replaceLabeledLine(text, rule.patterns, rule.value);
      if (updated !== null) {
        setParagraphTextPreservingStyle(xmlDoc, p, updated);
        break;
      }
    }
  }

  // 2. Populate quotation table rows by cloning sample row
  const tables = getElementsByW(xmlDoc, "tbl");
  if (analysis.tableIndex >= 0 && analysis.tableIndex < tables.length) {
    const tbl = tables[analysis.tableIndex];
    const rows = getDirectChildrenByW(tbl, "tr");
    const sampleRow = rows[analysis.sampleRowIndex];

    if (sampleRow) {
      // Find where summary rows start (after header)
      let summaryStartIndex = rows.length;
      for (let i = analysis.sampleRowIndex; i < rows.length; i++) {
        const rText = getElementText(rows[i]);
        if (isSummaryRowText(rText)) {
          summaryStartIndex = i;
          break;
        }
      }

      // Clone sampleRow for each customer-facing item
      const insertBeforeNode = rows[analysis.sampleRowIndex];
      for (const item of payload.items) {
        const clonedRow = sampleRow.cloneNode(true) as Element;
        const cells = getDirectChildrenByW(clonedRow, "tc");

        for (const col of columns) {
          if (col.mappedField === "ignore") continue;
          const cell = cells[col.colIndex];
          if (!cell) continue;
          const { text, align } = getFieldValue(
            item,
            col.mappedField,
            payload.currency
          );
          setCellTextPreservingStyle(xmlDoc, cell, text, align);
        }

        tbl.insertBefore(clonedRow, insertBeforeNode);
      }

      // Remove old sample rows between sampleRowIndex and summaryStartIndex
      const rowsToRemove = rows.slice(
        analysis.sampleRowIndex,
        summaryStartIndex
      );
      for (const oldRow of rowsToRemove) {
        if (oldRow.parentNode === tbl) {
          tbl.removeChild(oldRow);
        }
      }

      // 3. Update summary rows at the bottom of the table
      const updatedRows = getDirectChildrenByW(tbl, "tr");
      for (const row of updatedRows) {
        const rowText = getElementText(row).toLowerCase();
        const cells = getDirectChildrenByW(row, "tc");
        if (cells.length < 2) continue;
        const lastCell = cells[cells.length - 1];

        if (
          rowText.includes("cộng tiền") ||
          rowText.includes("tạm tính") ||
          rowText.includes("subtotal") ||
          rowText.includes("小计")
        ) {
          setCellTextPreservingStyle(
            xmlDoc,
            lastCell,
            formatMoneyPlain(payload.subtotal, payload.currency),
            "right"
          );
        } else if (
          rowText.includes("thuế") ||
          rowText.includes("vat") ||
          rowText.includes("增值税")
        ) {
          setCellTextPreservingStyle(
            xmlDoc,
            lastCell,
            formatMoneyPlain(payload.vatAmount, payload.currency),
            "right"
          );
        } else if (
          rowText.includes("tổng cộng") ||
          rowText.includes("thanh toán") ||
          rowText.includes("grand total") ||
          rowText.includes("总计") ||
          rowText.includes("合计")
        ) {
          setCellTextPreservingStyle(
            xmlDoc,
            lastCell,
            `${formatMoneyPlain(payload.grandTotal, payload.currency)} ${payload.currency}`,
            "right"
          );
        }
      }
    }
  }
}

/**
 * Generates a default clean executive quotation .docx when no custom company template is uploaded.
 */
async function generateDefaultQuoteDocx(
  payload: SanitizedQuotePayload
): Promise<Blob> {
  const isBilingual = payload.language === "vi-zh";
  const fontConfig = {
    ascii: "Times New Roman",
    hAnsi: "Times New Roman",
    eastAsia: "Microsoft YaHei",
    cs: "Times New Roman",
  };

  const makeRun = (
    text: string,
    opts?: { bold?: boolean; size?: number; color?: string; italics?: boolean }
  ) =>
    new TextRun({
      text,
      bold: opts?.bold,
      italics: opts?.italics,
      size: opts?.size ?? 22,
      color: opts?.color ?? "1E293B",
      font: fontConfig,
    });

  const headers = isBilingual
    ? [
        "STT\n序号",
        "Tên sản phẩm / Dịch vụ\n品名",
        "Quy cách\n规格",
        "ĐVT\n单位",
        "Số lượng\n数量",
        `Đơn giá (${payload.currency})\n单价`,
        `Thành tiền (${payload.currency})\n金额`,
      ]
    : [
        "STT",
        "Tên sản phẩm / Dịch vụ",
        "Quy cách",
        "ĐVT",
        "Số lượng",
        `Đơn giá (${payload.currency})`,
        `Thành tiền (${payload.currency})`,
      ];

  const colWidths = [700, 3100, 1700, 850, 1050, 1450, 1650];

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(
      (label, i) =>
        new TableCell({
          width: { size: colWidths[i], type: WidthType.DXA },
          shading: { fill: "0F172A", type: ShadingType.CLEAR, color: "auto" },
          margins: { top: 120, bottom: 120, left: 100, right: 100 },
          children: label.split("\n").map(
            (line) =>
              new Paragraph({
                alignment:
                  i >= 4
                    ? AlignmentType.RIGHT
                    : i === 0 || i === 3
                    ? AlignmentType.CENTER
                    : AlignmentType.LEFT,
                children: [makeRun(line, { bold: true, size: 20, color: "FFFFFF" })],
              })
          ),
        })
    ),
  });

  const itemRows = payload.items.map(
    (item) =>
      new TableRow({
        children: [
          { text: String(item.index), align: AlignmentType.CENTER },
          { text: item.name, align: AlignmentType.LEFT },
          { text: item.spec, align: AlignmentType.LEFT },
          { text: item.unit, align: AlignmentType.CENTER },
          { text: formatNumber(item.quantity, 0), align: AlignmentType.RIGHT },
          {
            text: formatMoneyPlain(item.unitPrice, payload.currency),
            align: AlignmentType.RIGHT,
          },
          {
            text: formatMoneyPlain(item.totalPrice, payload.currency),
            align: AlignmentType.RIGHT,
          },
        ].map(
          (col, idx) =>
            new TableCell({
              width: { size: colWidths[idx], type: WidthType.DXA },
              margins: { top: 100, bottom: 100, left: 100, right: 100 },
              children: [
                new Paragraph({
                  alignment: col.align,
                  children: [makeRun(col.text, { size: 21 })],
                }),
              ],
            })
        ),
      })
  );

  const makeSummaryRow = (label: string, value: string, highlight = false) =>
    new TableRow({
      children: [
        new TableCell({
          columnSpan: 6,
          shading: highlight
            ? { fill: "EFF6FF", type: ShadingType.CLEAR, color: "auto" }
            : undefined,
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                makeRun(label, {
                  bold: true,
                  size: highlight ? 22 : 20,
                  color: highlight ? "1D4ED8" : "334155",
                }),
              ],
            }),
          ],
        }),
        new TableCell({
          shading: highlight
            ? { fill: "EFF6FF", type: ShadingType.CLEAR, color: "auto" }
            : undefined,
          margins: { top: 100, bottom: 100, left: 100, right: 100 },
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                makeRun(value, {
                  bold: true,
                  size: highlight ? 22 : 20,
                  color: highlight ? "1D4ED8" : "0F172A",
                }),
              ],
            }),
          ],
        }),
      ],
    });

  const summaryRows = [
    makeSummaryRow(
      isBilingual ? "Cộng tiền hàng / 小计:" : "Cộng tiền hàng:",
      formatMoneyPlain(payload.subtotal, payload.currency)
    ),
    makeSummaryRow(
      isBilingual
        ? `Thuế VAT (${payload.vatPercent}%) / 增值税:`
        : `Thuế VAT (${payload.vatPercent}%):`,
      formatMoneyPlain(payload.vatAmount, payload.currency)
    ),
    makeSummaryRow(
      isBilingual
        ? `Tổng cộng thanh toán (${payload.currency}) / 总计:`
        : `Tổng cộng thanh toán (${payload.currency}):`,
      `${formatMoneyPlain(payload.grandTotal, payload.currency)} ${payload.currency}`,
      true
    ),
  ];

  const tableBorder = {
    style: BorderStyle.SINGLE,
    size: 4,
    color: "CBD5E1",
  };

  const doc = new DocxDocument({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 900, right: 900, bottom: 900, left: 900 },
          },
        },
        children: [
          new Paragraph({
            spacing: { after: 60 },
            children: [
              makeRun(payload.senderCompany || "SMARTQUOTE ENTERPRISE", {
                bold: true,
                size: 26,
                color: "0F172A",
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 240 },
            children: [
              makeRun(payload.senderContact || "", {
                size: 19,
                color: "64748B",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 260 },
            children: [
              makeRun(
                isBilingual ? "BẢNG BÁO GIÁ / 报价单" : "BẢNG BÁO GIÁ",
                { bold: true, size: 34, color: "1E3A8A" }
              ),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              makeRun(isBilingual ? "Kính gửi / 致: " : "Kính gửi: ", {
                bold: true,
              }),
              makeRun(payload.customerName || "Quý Khách hàng"),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              makeRun(
                isBilingual ? "Người liên hệ / 联系人: " : "Người liên hệ: ",
                { bold: true }
              ),
              makeRun(payload.contactPerson || "-"),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [
              makeRun(
                isBilingual ? "Số báo giá / 报价单号: " : "Số báo giá: ",
                { bold: true }
              ),
              makeRun(payload.quoteNo || "-"),
              makeRun("    |    ", { color: "94A3B8" }),
              makeRun(isBilingual ? "Ngày / 日期: " : "Ngày: ", { bold: true }),
              makeRun(formatDateVN(payload.quoteDate)),
              makeRun("    |    ", { color: "94A3B8" }),
              makeRun(isBilingual ? "Hiệu lực / 有效期: " : "Hiệu lực đến: ", {
                bold: true,
              }),
              makeRun(formatDateVN(payload.validUntil)),
            ],
          }),
          new Paragraph({ spacing: { after: 140 }, children: [] }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: tableBorder,
              bottom: tableBorder,
              left: tableBorder,
              right: tableBorder,
              insideHorizontal: tableBorder,
              insideVertical: tableBorder,
            },
            rows: [headerRow, ...itemRows, ...summaryRows],
          }),
          new Paragraph({ spacing: { before: 240, after: 80 }, children: [] }),
          new Paragraph({
            spacing: { after: 60 },
            children: [
              makeRun(
                isBilingual
                  ? "Điều khoản thanh toán / 付款条件: "
                  : "Điều khoản thanh toán: ",
                { bold: true }
              ),
              makeRun(payload.paymentTerms || "-"),
            ],
          }),
          new Paragraph({
            spacing: { after: 60 },
            children: [
              makeRun(
                isBilingual
                  ? "Điều kiện giao hàng / 交货条件: "
                  : "Điều kiện giao hàng: ",
                { bold: true }
              ),
              makeRun(payload.deliveryTerms || "-"),
            ],
          }),
          ...(payload.notes
            ? [
                new Paragraph({
                  spacing: { after: 120 },
                  children: [
                    makeRun(isBilingual ? "Ghi chú / 备注: " : "Ghi chú: ", {
                      bold: true,
                    }),
                    makeRun(payload.notes),
                  ],
                }),
              ]
            : []),
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}

export interface GenerateQuoteDocxOptions {
  payload: SanitizedQuotePayload;
  template?: {
    arrayBuffer: ArrayBuffer;
    analysis: DocxTemplateAnalysis;
    columnOverrides?: DocxColumnMapping[];
  } | null;
}

/**
 * Dual-mode Word (.docx) quotation generator.
 * - Uses saved company template (Mode A placeholder OR Mode B Smart Auto-Adapt) if available.
 * - Falls back to clean default executive template otherwise.
 * - Strictly isolated: only receives SanitizedQuotePayload (never internal costs/margins).
 */
export async function generateQuoteDocx({
  payload,
  template,
}: GenerateQuoteDocxOptions): Promise<Blob> {
  if (!template) {
    return generateDefaultQuoteDocx(payload);
  }

  const zip = await JSZip.loadAsync(template.arrayBuffer);
  const docFile = zip.file("word/document.xml");
  if (!docFile) {
    throw new Error("File mẫu công ty thiếu word/document.xml.");
  }

  const parser = new DOMParser();
  const serializer = new XMLSerializer();

  const xmlStr = await docFile.async("string");
  const xmlDoc = parser.parseFromString(xmlStr, "application/xml");

  if (template.analysis.mode === "placeholder") {
    applyModeAPlaceholders(xmlDoc, payload);
  } else {
    applyModeBAutoAdapt(
      xmlDoc,
      payload,
      template.analysis,
      template.columnOverrides
    );
  }

  zip.file("word/document.xml", serializer.serializeToString(xmlDoc));

  // Also replace placeholders in headers/footers if present in Mode A
  if (template.analysis.mode === "placeholder") {
    const globalMap = buildPlaceholderMap(payload);
    const hfFiles = Object.keys(zip.files).filter(
      (name) =>
        (name.startsWith("word/header") || name.startsWith("word/footer")) &&
        name.endsWith(".xml")
    );
    for (const hfName of hfFiles) {
      const hfFile = zip.file(hfName);
      if (!hfFile) continue;
      const hfXml = await hfFile.async("string");
      if (!hfXml.includes("{{")) continue;
      const hfDoc = parser.parseFromString(hfXml, "application/xml");
      const paragraphs = getElementsByW(hfDoc, "p");
      for (const p of paragraphs) {
        const text = getElementText(p);
        if (!text.includes("{{")) continue;
        const replaced = replacePlaceholdersInText(text, globalMap);
        if (replaced !== text) {
          setParagraphTextPreservingStyle(hfDoc, p, replaced);
        }
      }
      zip.file(hfName, serializer.serializeToString(hfDoc));
    }
  }

  return zip.generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
