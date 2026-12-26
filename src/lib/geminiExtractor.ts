import { GoogleGenAI, Type } from "@google/genai";
import * as XLSX from "xlsx";
import type {
  CostCategory,
  Currency,
  ExtractedCostDraft,
  GeminiModel,
} from "@/types";
import { createId } from "./format";

export const FALLBACK_MODELS: GeminiModel[] = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-flash-latest",
];

const RETRY_DELAYS_MS = [2000, 4000, 8000];

interface RawExtractedItem {
  name?: string;
  category?: string;
  unit?: string;
  quantity?: number | string;
  unit_price?: number | string;
  currency?: string;
  wastage_percent?: number | string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes("503") ||
    lower.includes("429") ||
    lower.includes("unavailable") ||
    lower.includes("overloaded") ||
    lower.includes("resource_exhausted") ||
    lower.includes("rate limit") ||
    lower.includes("quota")
  );
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Không thể đọc tệp ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function spreadsheetToText(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const parts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    if (csv.trim()) {
      parts.push(`--- Sheet: ${sheetName} ---\n${csv}`);
    }
  }
  return parts.join("\n\n");
}

function normalizeCategory(raw?: string): CostCategory {
  const v = (raw ?? "").toLowerCase().trim();
  if (v === "raw_material" || v.includes("raw") || v.includes("nguyên")) {
    return "raw_material";
  }
  if (v === "processing" || v.includes("gia công") || v.includes("process")) {
    return "processing";
  }
  if (
    v === "shipping" ||
    v.includes("vận chuyển") ||
    v.includes("ship") ||
    v.includes("logistic")
  ) {
    return "shipping";
  }
  if (
    v === "warehousing" ||
    v.includes("kho") ||
    v.includes("đóng gói") ||
    v.includes("warehous")
  ) {
    return "warehousing";
  }
  return "raw_material";
}

function normalizeCurrency(raw?: string): Currency {
  const v = (raw ?? "").toUpperCase().trim();
  if (v === "USD" || v.includes("$")) return "USD";
  if (v === "CNY" || v === "RMB" || v.includes("¥") || v.includes("NDT")) {
    return "CNY";
  }
  return "VND";
}

function toNumber(val: number | string | undefined, fallback: number): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const cleaned = val.replace(/[^\d.,-]/g, "").replace(/,/g, "");
    const num = Number(cleaned);
    if (Number.isFinite(num)) return num;
  }
  return fallback;
}

export interface ExtractCostsOptions {
  apiKey: string;
  preferredModel: GeminiModel;
  files: File[];
  pastedText: string;
  onStatus?: (message: string) => void;
}

export interface ExtractCostsResult {
  items: ExtractedCostDraft[];
  usedModel: GeminiModel;
}

const SYSTEM_PROMPT = `Bạn là chuyên gia bóc tách chi phí đầu vào (Landed Cost) cho doanh nghiệp sản xuất & thương mại Việt Nam - Trung Quốc.
Hãy phân tích tất cả hình ảnh hóa đơn/bảng giá, file PDF, bảng tính Excel/CSV hoặc tin nhắn Zalo/WeChat được cung cấp và trích xuất danh sách các hạng mục chi phí đầu vào.

Yêu cầu phân loại CHÍNH XÁC trường "category" vào đúng 1 trong 4 giá trị:
- "raw_material": Nguyên vật liệu thô, linh kiện, phụ liệu, bao bì trực tiếp.
- "processing": Chi phí gia công, in ấn, lắp ráp, thành phẩm thuê ngoài.
- "shipping": Cước vận chuyển, logistics, khai hải quan, nâng hạ container.
- "warehousing": Lưu kho, đóng gói phụ, bảo quản, quản lý chung, chi phí khác.

Quy tắc chuẩn hóa:
- "currency" chỉ nhận "VND", "USD", hoặc "CNY" (nếu ghi RMB/NDT/元/¥ thì trả về "CNY", nếu ghi $/USD thì trả về "USD", mặc định "VND").
- "unit_price" là số thuần (không có ký tự tiền tệ hay dấu phân cách hàng nghìn).
- "quantity" là định mức / số lượng (mặc định 1 nếu không nêu rõ).
- "wastage_percent" là tỷ lệ hao hụt dự kiến (%) — nếu là nguyên vật liệu mà không ghi rõ có thể để 0 hoặc 2-3 nếu có đề cập hao hụt.
- Trả về JSON array chuẩn theo schema.`;

export async function extractCostsWithGemini(
  options: ExtractCostsOptions
): Promise<ExtractCostsResult> {
  const { apiKey, preferredModel, files, pastedText, onStatus } = options;
  if (!apiKey.trim()) {
    throw new Error(
      "Vui lòng nhập Gemini API Key trong phần Cài đặt (biểu tượng bánh răng trên thanh Header)."
    );
  }

  if (files.length === 0 && !pastedText.trim()) {
    throw new Error(
      "Vui lòng tải lên ít nhất 1 tệp (ảnh, PDF, Excel/CSV) hoặc dán nội dung báo giá."
    );
  }

  onStatus?.("Đang chuẩn bị dữ liệu đầu vào...");

  const contentParts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [{ text: SYSTEM_PROMPT }];

  if (pastedText.trim()) {
    contentParts.push({
      text: `Nội dung văn bản / tin nhắn báo giá:\n${pastedText.trim()}`,
    });
  }

  for (const file of files) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "xlsx" || ext === "xls" || ext === "csv") {
      const sheetText = await spreadsheetToText(file);
      contentParts.push({
        text: `Dữ liệu từ tệp bảng tính "${file.name}":\n${sheetText}`,
      });
    } else if (
      file.type.startsWith("image/") ||
      file.type === "application/pdf" ||
      ext === "pdf" ||
      ext === "png" ||
      ext === "jpg" ||
      ext === "jpeg" ||
      ext === "webp"
    ) {
      const mimeType =
        file.type ||
        (ext === "pdf"
          ? "application/pdf"
          : ext === "png"
          ? "image/png"
          : "image/jpeg");
      const base64 = await fileToBase64(file);
      contentParts.push({
        inlineData: {
          mimeType,
          data: base64,
        },
      });
    } else {
      const txt = await file.text();
      contentParts.push({
        text: `Nội dung tệp "${file.name}":\n${txt}`,
      });
    }
  }

  const modelQueue: GeminiModel[] = [
    preferredModel,
    ...FALLBACK_MODELS.filter((m) => m !== preferredModel),
  ];

  const ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  let lastError: unknown = null;

  for (let mIdx = 0; mIdx < modelQueue.length; mIdx++) {
    const model = modelQueue[mIdx];

    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        onStatus?.(
          attempt === 0
            ? `Đang bóc tách chi phí bằng ${model}...`
            : `Thử lại lần ${attempt}/${RETRY_DELAYS_MS.length} với ${model}...`
        );

        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: contentParts,
            },
          ],
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  category: {
                    type: Type.STRING,
                    enum: [
                      "raw_material",
                      "processing",
                      "shipping",
                      "warehousing",
                    ],
                  },
                  unit: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                  unit_price: { type: Type.NUMBER },
                  currency: {
                    type: Type.STRING,
                    enum: ["VND", "USD", "CNY"],
                  },
                  wastage_percent: { type: Type.NUMBER },
                },
                required: [
                  "name",
                  "category",
                  "unit",
                  "quantity",
                  "unit_price",
                  "currency",
                  "wastage_percent",
                ],
              },
            },
          },
        });

        const rawText = response.text ?? "[]";
        const parsed = JSON.parse(rawText) as RawExtractedItem[];
        if (!Array.isArray(parsed)) {
          throw new Error("AI không trả về danh sách JSON hợp lệ.");
        }

        const items: ExtractedCostDraft[] = parsed
          .filter((item) => item && typeof item.name === "string" && item.name.trim())
          .map((item) => ({
            id: createId("draft"),
            selected: true,
            name: String(item.name ?? "").trim(),
            category: normalizeCategory(item.category),
            unit: String(item.unit ?? "cái").trim() || "cái",
            quantity: Math.max(0, toNumber(item.quantity, 1)),
            unit_price: Math.max(0, toNumber(item.unit_price, 0)),
            currency: normalizeCurrency(item.currency),
            wastage_percent: Math.max(0, toNumber(item.wastage_percent, 0)),
          }));

        return { items, usedModel: model };
      } catch (err) {
        lastError = err;
        const retryable = isRetryableError(err);

        if (retryable && attempt < RETRY_DELAYS_MS.length) {
          const delay = RETRY_DELAYS_MS[attempt];
          onStatus?.(
            `Model ${model} đang quá tải (503/429). Tự động thử lại sau ${delay / 1000}s...`
          );
          await sleep(delay);
          continue;
        }

        // If retryable and exhausted retries for this model, fallback to next model
        if (retryable && mIdx < modelQueue.length - 1) {
          onStatus?.(
            `${model} tạm gián đoạn. Tự động chuyển dự phòng sang ${modelQueue[mIdx + 1]}...`
          );
          break;
        }

        // Non-retryable error (e.g. invalid API key 401/403)
        if (!retryable) {
          throw err;
        }
      }
    }
  }

  throw new Error(
    `Không thể kết nối Gemini sau khi thử dự phòng tất cả các model (${modelQueue.join(
      ", "
    )}). Chi tiết: ${lastError instanceof Error ? lastError.message : String(lastError)}`
  );
}
