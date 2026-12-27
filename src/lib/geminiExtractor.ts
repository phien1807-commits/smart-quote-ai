import * as XLSX from "xlsx";
import type {
  AiProvider,
  CostCategory,
  Currency,
  DynamicModelOption,
  ExtractedCostDraft,
} from "@/types";
import { createId } from "./format";

export interface ProviderConfig {
  id: AiProvider;
  name: string;
  baseUrl: string;
  keyPlaceholder: string;
  keyHint: string;
}

export const AI_PROVIDERS: Record<AiProvider, ProviderConfig> = {
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    keyPlaceholder: "AIzaSy...",
    keyHint: "Lấy tại Google AI Studio (aistudio.google.com)",
  },
  groq: {
    id: "groq",
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    keyPlaceholder: "gsk_...",
    keyHint: "Lấy tại console.groq.com",
  },
  openai: {
    id: "openai",
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    keyPlaceholder: "sk-...",
    keyHint: "Lấy tại platform.openai.com",
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    keyPlaceholder: "sk-or-v1-...",
    keyHint: "Lấy tại openrouter.ai/keys",
  },
};

export const AI_PROVIDER_LIST: ProviderConfig[] = [
  AI_PROVIDERS.gemini,
  AI_PROVIDERS.groq,
  AI_PROVIDERS.openai,
  AI_PROVIDERS.openrouter,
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

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 503;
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
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: "",
    });
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    if (rows.length > 0) {
      parts.push(
        `--- Sheet: ${sheetName} (JSON) ---\n${JSON.stringify(rows, null, 2)}`
      );
    } else if (csv.trim()) {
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

function parseJsonArrayFromModelText(rawText: string): RawExtractedItem[] {
  const trimmed = rawText.trim();
  // Strip optional markdown code fences
  const stripped = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const tryParse = (candidate: string): RawExtractedItem[] | null => {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (Array.isArray(parsed)) return parsed as RawExtractedItem[];
      if (
        parsed &&
        typeof parsed === "object" &&
        "items" in parsed &&
        Array.isArray((parsed as { items: unknown }).items)
      ) {
        return (parsed as { items: RawExtractedItem[] }).items;
      }
      return null;
    } catch {
      return null;
    }
  };

  const direct = tryParse(stripped);
  if (direct) return direct;

  const firstBracket = stripped.indexOf("[");
  const lastBracket = stripped.lastIndexOf("]");
  if (firstBracket >= 0 && lastBracket > firstBracket) {
    const sliced = tryParse(stripped.slice(firstBracket, lastBracket + 1));
    if (sliced) return sliced;
  }

  throw new Error("Model không trả về mảng JSON chi phí hợp lệ.");
}

/**
 * 100% Dynamic Model Discovery directly from the provider's live API.
 * Zero hardcoded model names.
 */
export async function fetchProviderModels(
  provider: AiProvider,
  apiKey: string
): Promise<DynamicModelOption[]> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error(
      `Vui lòng nhập API Key cho ${AI_PROVIDERS[provider].name} trước khi tải danh sách model.`
    );
  }

  if (provider === "gemini") {
    const models: DynamicModelOption[] = [];
    let pageToken: string | undefined = undefined;

    do {
      const url = new URL(`${AI_PROVIDERS.gemini.baseUrl}/models`);
      url.searchParams.set("key", key);
      url.searchParams.set("pageSize", "1000");
      if (pageToken) {
        url.searchParams.set("pageToken", pageToken);
      }

      const res = await fetch(url.toString(), { method: "GET" });
      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        throw new Error(
          `Không thể tải danh sách model Gemini (HTTP ${res.status}): ${errBody.slice(0, 200)}`
        );
      }

      const data = (await res.json()) as {
        models?: Array<{
          name?: string;
          displayName?: string;
          supportedGenerationMethods?: string[];
        }>;
        nextPageToken?: string;
      };

      for (const m of data.models ?? []) {
        if (
          !m.name ||
          !Array.isArray(m.supportedGenerationMethods) ||
          !m.supportedGenerationMethods.includes("generateContent")
        ) {
          continue;
        }
        const id = m.name.replace(/^models\//, "");
        const displayName = m.displayName?.trim();
        models.push({
          id,
          label: displayName && displayName !== id ? `${displayName} (${id})` : id,
        });
      }

      pageToken = data.nextPageToken;
    } while (pageToken);

    if (models.length === 0) {
      throw new Error(
        "API Key Gemini không trả về model nào hỗ trợ generateContent."
      );
    }

    return models;
  }

  // OpenAI-compatible providers: Groq, OpenAI, OpenRouter
  const cfg = AI_PROVIDERS[provider];
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
  };
  if (provider === "openrouter") {
    headers["X-Title"] = "SmartQuote AI";
  }

  const res = await fetch(`${cfg.baseUrl}/models`, {
    method: "GET",
    headers,
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(
      `Không thể tải danh sách model ${cfg.name} (HTTP ${res.status}): ${errBody.slice(0, 200)}`
    );
  }

  const data = (await res.json()) as {
    data?: Array<{ id?: string; name?: string }>;
  };

  const models: DynamicModelOption[] = (data.data ?? [])
    .filter((m): m is { id: string; name?: string } => Boolean(m?.id))
    .map((m) => ({
      id: m.id,
      label: m.name && m.name !== m.id ? `${m.name} (${m.id})` : m.id,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

  if (models.length === 0) {
    throw new Error(`API Key ${cfg.name} không trả về model nào.`);
  }

  return models;
}

export interface ExtractCostsOptions {
  provider: AiProvider;
  apiKey: string;
  modelId: string;
  files: File[];
  pastedText: string;
  onStatus?: (message: string) => void;
}

export interface ExtractCostsResult {
  items: ExtractedCostDraft[];
  usedModel: string;
  usedProvider: AiProvider;
}

const SYSTEM_PROMPT = `Bạn là chuyên gia bóc tách chi phí đầu vào ngành Vải / Dệt Nhuộm (Textile Landed Cost) cho doanh nghiệp sản xuất & thương mại Việt Nam - Trung Quốc.
Hãy phân tích tất cả hình ảnh hóa đơn/bảng giá, file PDF, bảng tính Excel/CSV hoặc tin nhắn Zalo/WeChat được cung cấp và trích xuất danh sách các hạng mục chi phí đầu vào.

Chỉ trả về MỘT MẢNG JSON hợp lệ (không kèm giải thích ngoài JSON), mỗi phần tử có đúng 7 trường:
- "name": string (Tên hạng mục chi phí: loại sợi, công dệt, nhuộm, hóa chất, phụ liệu cầm màu, khấu hao máy móc, vận chuyển...)
- "category": một trong 4 giá trị chính xác:
  + "raw_material": Giá sợi (sợi dọc, sợi ngang, sợi Cotton/Linen/Poly/Spandex...), nguyên liệu đầu vào.
  + "processing": Giá dệt, giá nhuộm, hóa chất nhuộm, phụ liệu giữ màu/cầm màu, chi phí giặt nhuộm & hậu chỉnh lý (Regular / Swatch).
  + "shipping": Giá vận chuyển, cước logistics, khai hải quan, phí ra cảng FOB.
  + "warehousing": Chi phí khấu hao máy móc (máy dệt, máy nhuộm), lưu kho, đóng gói, quản lý chung.
- "unit": string (Đơn vị tính: kg, mét, yard, lô, chuyến, ngày...)
- "quantity": number (Định mức / số lượng, mặc định 1 nếu không nêu rõ)
- "unit_price": number (Đơn giá gốc dạng số thuần, không ký tự tiền tệ hay dấu phẩy)
- "currency": "VND" | "USD" | "CNY" (RMB/NDT/元/¥ → "CNY", $/USD → "USD", mặc định "VND")
- "wastage_percent": number (Tỷ lệ hao hụt dự kiến %, mặc định 0 nếu không đề cập)`;

export async function extractCostsWithAi(
  options: ExtractCostsOptions
): Promise<ExtractCostsResult> {
  const { provider, apiKey, modelId, files, pastedText, onStatus } = options;
  const providerCfg = AI_PROVIDERS[provider];

  if (!apiKey.trim()) {
    throw new Error(
      `Chưa có API Key cho ${providerCfg.name}. Vui lòng bấm nút bánh răng trên Header để nhập API Key.`
    );
  }

  if (!modelId.trim()) {
    throw new Error(
      `Chưa chọn model cho ${providerCfg.name}. Vui lòng bấm "Làm mới Model" trên thanh Header rồi chọn một model.`
    );
  }

  if (files.length === 0 && !pastedText.trim()) {
    throw new Error(
      "Vui lòng tải lên ít nhất 1 tệp (ảnh, PDF, Excel/CSV) hoặc dán nội dung báo giá."
    );
  }

  onStatus?.("Đang chuẩn bị dữ liệu đầu vào...");

  if (provider === "gemini") {
    return extractWithGeminiV1Beta({
      apiKey: apiKey.trim(),
      modelId: modelId.trim(),
      files,
      pastedText,
      onStatus,
    });
  }

  return extractWithOpenAiCompatible({
    provider,
    apiKey: apiKey.trim(),
    modelId: modelId.trim(),
    files,
    pastedText,
    onStatus,
  });
}

async function extractWithGeminiV1Beta(params: {
  apiKey: string;
  modelId: string;
  files: File[];
  pastedText: string;
  onStatus?: (message: string) => void;
}): Promise<ExtractCostsResult> {
  const { apiKey, modelId, files, pastedText, onStatus } = params;

  const parts: Array<
    { text: string } | { inline_data: { mime_type: string; data: string } }
  > = [{ text: SYSTEM_PROMPT }];

  if (pastedText.trim()) {
    parts.push({
      text: `Nội dung văn bản / tin nhắn báo giá:\n${pastedText.trim()}`,
    });
  }

  for (const file of files) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "xlsx" || ext === "xls" || ext === "csv") {
      const sheetText = await spreadsheetToText(file);
      parts.push({
        text: `Dữ liệu từ tệp bảng tính "${file.name}":\n${sheetText}`,
      });
    } else if (
      file.type.startsWith("image/") ||
      file.type === "application/pdf" ||
      ["pdf", "png", "jpg", "jpeg", "webp"].includes(ext)
    ) {
      const mimeType =
        file.type ||
        (ext === "pdf"
          ? "application/pdf"
          : ext === "png"
          ? "image/png"
          : ext === "webp"
          ? "image/webp"
          : "image/jpeg");
      const base64 = await fileToBase64(file);
      parts.push({
        inline_data: {
          mime_type: mimeType,
          data: base64,
        },
      });
    } else {
      const txt = await file.text();
      parts.push({
        text: `Nội dung tệp "${file.name}":\n${txt}`,
      });
    }
  }

  const endpoint = `${AI_PROVIDERS.gemini.baseUrl}/models/${encodeURIComponent(
    modelId
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    onStatus?.(
      attempt === 0
        ? `Đang bóc tách chi phí bằng ${modelId} (Gemini v1beta)...`
        : `Thử lại lần ${attempt}/${RETRY_DELAYS_MS.length} với ${modelId}...`
    );

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
        },
      }),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawText =
        json.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("") ?? "[]";
      const parsed = parseJsonArrayFromModelText(rawText);
      return {
        items: mapRawItemsToDrafts(parsed),
        usedModel: modelId,
        usedProvider: "gemini",
      };
    }

    const errText = await res.text().catch(() => "");
    lastError = new Error(
      `Lỗi Gemini v1beta (HTTP ${res.status}) với model "${modelId}": ${errText.slice(0, 260)}`
    );

    if (isRetryableStatus(res.status) && attempt < RETRY_DELAYS_MS.length) {
      const delay = RETRY_DELAYS_MS[attempt];
      onStatus?.(
        `Model ${modelId} tạm quá tải (HTTP ${res.status}). Tự động thử lại sau ${delay / 1000}s...`
      );
      await sleep(delay);
      continue;
    }

    throw lastError;
  }

  throw lastError ?? new Error("Không thể kết nối Gemini API.");
}

async function extractWithOpenAiCompatible(params: {
  provider: Exclude<AiProvider, "gemini">;
  apiKey: string;
  modelId: string;
  files: File[];
  pastedText: string;
  onStatus?: (message: string) => void;
}): Promise<ExtractCostsResult> {
  const { provider, apiKey, modelId, files, pastedText, onStatus } = params;
  const cfg = AI_PROVIDERS[provider];

  const userContent: Array<
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string } }
  > = [];

  if (pastedText.trim()) {
    userContent.push({
      type: "text",
      text: `Nội dung văn bản / tin nhắn báo giá:\n${pastedText.trim()}`,
    });
  }

  for (const file of files) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "xlsx" || ext === "xls" || ext === "csv") {
      const sheetText = await spreadsheetToText(file);
      userContent.push({
        type: "text",
        text: `Dữ liệu từ tệp bảng tính "${file.name}":\n${sheetText}`,
      });
    } else if (
      file.type.startsWith("image/") ||
      ["png", "jpg", "jpeg", "webp"].includes(ext)
    ) {
      const mimeType =
        file.type ||
        (ext === "png"
          ? "image/png"
          : ext === "webp"
          ? "image/webp"
          : "image/jpeg");
      const base64 = await fileToBase64(file);
      userContent.push({
        type: "image_url",
        image_url: { url: `data:${mimeType};base64,${base64}` },
      });
    } else if (ext === "pdf" || file.type === "application/pdf") {
      throw new Error(
        `Provider ${cfg.name} không hỗ trợ gửi trực tiếp tệp PDF nhị phân trên trình duyệt. Hãy chọn Google Gemini để đọc PDF, hoặc chuyển sang ảnh/Excel.`
      );
    } else {
      const txt = await file.text();
      userContent.push({
        type: "text",
        text: `Nội dung tệp "${file.name}":\n${txt}`,
      });
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === "openrouter") {
    headers["X-Title"] = "SmartQuote AI";
  }

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    onStatus?.(
      attempt === 0
        ? `Đang bóc tách chi phí bằng ${modelId} (${cfg.name})...`
        : `Thử lại lần ${attempt}/${RETRY_DELAYS_MS.length} với ${modelId}...`
    );

    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: modelId,
        temperature: 0.1,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
      }),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawText = json.choices?.[0]?.message?.content ?? "[]";
      const parsed = parseJsonArrayFromModelText(rawText);
      return {
        items: mapRawItemsToDrafts(parsed),
        usedModel: modelId,
        usedProvider: provider,
      };
    }

    const errText = await res.text().catch(() => "");
    lastError = new Error(
      `Lỗi ${cfg.name} (HTTP ${res.status}) với model "${modelId}": ${errText.slice(0, 260)}`
    );

    if (isRetryableStatus(res.status) && attempt < RETRY_DELAYS_MS.length) {
      const delay = RETRY_DELAYS_MS[attempt];
      onStatus?.(
        `Model ${modelId} tạm quá tải (HTTP ${res.status}). Tự động thử lại sau ${delay / 1000}s...`
      );
      await sleep(delay);
      continue;
    }

    throw lastError;
  }

  throw lastError ?? new Error(`Không thể kết nối ${cfg.name}.`);
}

function mapRawItemsToDrafts(parsed: RawExtractedItem[]): ExtractedCostDraft[] {
  return parsed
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
}
