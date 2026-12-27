import type {
  AppSettings,
  MasterCostRecord,
  SavedQuoteRecord,
  StoredDocxTemplate,
} from "@/types";

const SETTINGS_KEY = "smartquote_ai_settings_v1";
const MASTER_COSTS_KEY = "smartquote_ai_master_costs_v1";
const QUOTE_HISTORY_KEY = "smartquote_ai_history_v1";

const IDB_NAME = "SmartQuoteAI_DB";
const IDB_VERSION = 1;
const TEMPLATE_STORE = "docx_templates";
const ACTIVE_TEMPLATE_ID = "company_active_template";

export const DEFAULT_SETTINGS: AppSettings = {
  provider: "gemini",
  apiKeys: {
    gemini: "",
    groq: "",
    openai: "",
    openrouter: "",
  },
  selectedModels: {
    gemini: "",
    groq: "",
    openai: "",
    openrouter: "",
  },
  discoveredModels: {
    gemini: [],
    groq: [],
    openai: [],
    openrouter: [],
  },
  exchangeRates: {
    USD: 25450,
    CNY: 3520,
  },
  quoteCurrency: "VND",
  language: "vi",
};

export const DEFAULT_MASTER_COSTS: MasterCostRecord[] = [
  {
    id: "mc_1",
    name: "Sợi Polyester 75D/72F (Vải Satin)",
    category: "raw_material",
    unit: "kg",
    unit_price: 52000,
    currency: "VND",
    wastage_percent: 3,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "mc_2",
    name: "Sợi Linen 14Nm tự nhiên",
    category: "raw_material",
    unit: "kg",
    unit_price: 4.8,
    currency: "USD",
    wastage_percent: 4,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "mc_3",
    name: "Công dệt vải (Satin / Plain / Linen)",
    category: "processing",
    unit: "mét",
    unit_price: 8500,
    currency: "VND",
    wastage_percent: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "mc_4",
    name: "Nhuộm + Hóa chất nhuộm & Phụ liệu cầm màu / giữ màu",
    category: "processing",
    unit: "mét",
    unit_price: 9200,
    currency: "VND",
    wastage_percent: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "mc_5",
    name: "Cước vận chuyển & thủ tục ra cảng (FOB)",
    category: "shipping",
    unit: "chuyến",
    unit_price: 3800000,
    currency: "VND",
    wastage_percent: 0,
    shipping_mode: "per_batch",
    updatedAt: new Date().toISOString(),
  },
  {
    id: "mc_6",
    name: "Khấu hao máy dệt / máy nhuộm & bảo trì",
    category: "warehousing",
    unit: "ngày",
    unit_price: 650000,
    currency: "VND",
    wastage_percent: 0,
    warehousing_mode: "duration",
    updatedAt: new Date().toISOString(),
  },
];

export function loadSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings> & {
      apiKey?: string;
    };

    const migratedGeminiKey =
      parsed.apiKeys?.gemini ?? (typeof parsed.apiKey === "string" ? parsed.apiKey : "");

    return {
      ...DEFAULT_SETTINGS,
      provider: parsed.provider ?? "gemini",
      quoteCurrency: parsed.quoteCurrency ?? DEFAULT_SETTINGS.quoteCurrency,
      language: parsed.language ?? DEFAULT_SETTINGS.language,
      ratesUpdatedAt: parsed.ratesUpdatedAt,
      ratesSource: parsed.ratesSource,
      apiKeys: {
        ...DEFAULT_SETTINGS.apiKeys,
        ...(parsed.apiKeys ?? {}),
        gemini: migratedGeminiKey,
      },
      selectedModels: {
        ...DEFAULT_SETTINGS.selectedModels,
        ...(parsed.selectedModels ?? {}),
      },
      discoveredModels: {
        ...DEFAULT_SETTINGS.discoveredModels,
        ...(parsed.discoveredModels ?? {}),
      },
      exchangeRates: {
        ...DEFAULT_SETTINGS.exchangeRates,
        ...(parsed.exchangeRates ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMasterCosts(): MasterCostRecord[] {
  if (typeof window === "undefined") return DEFAULT_MASTER_COSTS;
  try {
    const raw = window.localStorage.getItem(MASTER_COSTS_KEY);
    if (!raw) return DEFAULT_MASTER_COSTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_MASTER_COSTS;
  } catch {
    return DEFAULT_MASTER_COSTS;
  }
}

export function saveMasterCosts(records: MasterCostRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MASTER_COSTS_KEY, JSON.stringify(records));
  } catch {
    // Ignore
  }
}

export function loadQuoteHistory(): SavedQuoteRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUOTE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQuoteHistory(records: SavedQuoteRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUOTE_HISTORY_KEY, JSON.stringify(records));
  } catch {
    // Ignore
  }
}

// --- IndexedDB for Company .docx Template ---

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB không khả dụng trên trình duyệt này."));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TEMPLATE_STORE)) {
        db.createObjectStore(TEMPLATE_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Không thể mở IndexedDB."));
  });
}

export async function saveDocxTemplateToIDB(
  template: Omit<StoredDocxTemplate, "id">
): Promise<StoredDocxTemplate> {
  const db = await openDatabase();
  const record: StoredDocxTemplate = {
    ...template,
    id: ACTIVE_TEMPLATE_ID,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TEMPLATE_STORE, "readwrite");
    const store = tx.objectStore(TEMPLATE_STORE);
    const req = store.put(record);
    req.onsuccess = () => resolve(record);
    req.onerror = () =>
      reject(req.error ?? new Error("Lỗi lưu file mẫu .docx vào IndexedDB."));
  });
}

export async function loadDocxTemplateFromIDB(): Promise<StoredDocxTemplate | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(TEMPLATE_STORE, "readonly");
      const store = tx.objectStore(TEMPLATE_STORE);
      const req = store.get(ACTIVE_TEMPLATE_ID);
      req.onsuccess = () =>
        resolve((req.result as StoredDocxTemplate | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteDocxTemplateFromIDB(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TEMPLATE_STORE, "readwrite");
      const store = tx.objectStore(TEMPLATE_STORE);
      const req = store.delete(ACTIVE_TEMPLATE_ID);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore
  }
}
