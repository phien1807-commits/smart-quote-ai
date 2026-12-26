"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Calculator,
  CheckCircle2,
  Globe,
  Settings,
  Sparkles,
} from "lucide-react";
import type {
  AppSettings,
  CostItem,
  MasterCostRecord,
  QuoteCustomerInfo,
  SavedQuoteRecord,
  SimulationParams,
  StoredDocxTemplate,
} from "@/types";
import {
  DEFAULT_MASTER_COSTS,
  DEFAULT_SETTINGS,
  loadDocxTemplateFromIDB,
  loadMasterCosts,
  loadQuoteHistory,
  loadSettings,
  saveMasterCosts,
  saveQuoteHistory,
  saveSettings,
} from "@/lib/storage";
import {
  buildSanitizedQuotePayload,
  calculateCostingSummary,
} from "@/lib/costingEngine";
import { addDaysISO, createId, getTodayISO } from "@/lib/format";
import { SettingsModal } from "./SettingsModal";
import { AiCostExtractor } from "./AiCostExtractor";
import { CostingWorkspace } from "./CostingWorkspace";
import { LocalDataPanel } from "./LocalDataPanel";
import { QuoteExportPanel } from "./QuoteExportPanel";

const INITIAL_COST_ITEMS: CostItem[] = [
  {
    id: "init_1",
    name: "Hạt nhựa PP nguyên sinh",
    category: "raw_material",
    unit: "kg",
    quantity: 0.35,
    unit_price: 34500,
    currency: "VND",
    wastage_percent: 3,
  },
  {
    id: "init_2",
    name: "Gioăng silicone chống tràn (nhập khẩu)",
    category: "raw_material",
    unit: "cái",
    quantity: 1,
    unit_price: 1.4,
    currency: "CNY",
    wastage_percent: 2,
  },
  {
    id: "init_3",
    name: "Gia công ép khuôn & in logo 2 màu",
    category: "processing",
    unit: "cái",
    quantity: 1,
    unit_price: 6800,
    currency: "VND",
    wastage_percent: 0,
  },
  {
    id: "init_4",
    name: "Vận chuyển giao hàng toàn lô (Xe tải 2.5T)",
    category: "shipping",
    unit: "chuyến",
    quantity: 1,
    unit_price: 2500000,
    currency: "VND",
    wastage_percent: 0,
    shipping_mode: "per_batch",
  },
  {
    id: "init_5",
    name: "Lưu kho & đóng gói thùng carton",
    category: "warehousing",
    unit: "ngày",
    quantity: 5,
    unit_price: 180000,
    currency: "VND",
    wastage_percent: 0,
    warehousing_mode: "duration",
  },
];

const INITIAL_SIMULATION: SimulationParams = {
  moq: 1000,
  formula: "margin",
  targetProfitPercent: 25,
  vatPercent: 8,
  discountPercent: 0,
};

function createDefaultCustomer(): QuoteCustomerInfo {
  return {
    companyName: "Công ty TNHH Thương mại & Phân phối Minh Khang",
    contactPerson: "Ms. Trần Thảo Vy",
    quoteNo: `SQ-${new Date().getFullYear()}-001`,
    quoteDate: getTodayISO(),
    validUntil: addDaysISO(15),
    paymentTerms: "Đặt cọc 30% khi xác nhận đơn hàng, 70% trước khi giao hàng.",
    deliveryTerms: "Giao hàng tại kho khách hàng trong vòng 10-12 ngày làm việc.",
    productName: "Hộp thực phẩm nhựa PP cao cấp có gioăng silicone",
    productNameZh: "食品级PP密封保鲜盒（含硅胶圈）",
    productSpec: "Dung tích 750ml, 165x115x60mm, in logo 2 màu",
    productUnit: "Cái",
    notes: "Đơn giá áp dụng cho số lượng tối thiểu (MOQ) nêu trên.",
    senderCompany: "CÔNG TY TNHH GIẢI PHÁP SẢN XUẤT SMARTQUOTE",
    senderContact: "Hotline: 0900 123 456 | Email: sales@smartquote.vn",
  };
}

export function SmartQuoteApp() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [items, setItems] = useState<CostItem[]>(INITIAL_COST_ITEMS);
  const [simulation, setSimulation] =
    useState<SimulationParams>(INITIAL_SIMULATION);
  const [customer, setCustomer] = useState<QuoteCustomerInfo>(
    createDefaultCustomer
  );
  const [masterCosts, setMasterCosts] =
    useState<MasterCostRecord[]>(DEFAULT_MASTER_COSTS);
  const [history, setHistory] = useState<SavedQuoteRecord[]>([]);
  const [storedTemplate, setStoredTemplate] =
    useState<StoredDocxTemplate | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Hydrate persisted state from localStorage & IndexedDB on client mount
  useEffect(() => {
    setSettings(loadSettings());
    setMasterCosts(loadMasterCosts());
    setHistory(loadQuoteHistory());
    loadDocxTemplateFromIDB().then((tpl) => {
      if (tpl) setStoredTemplate(tpl);
    });
  }, []);

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
    showToast("Đã lưu cấu hình API Key & Tỷ giá.");
  };

  const handleToggleLanguage = (lang: AppSettings["language"]) => {
    const next = { ...settings, language: lang };
    setSettings(next);
    saveSettings(next);
  };

  const handleChangeMasterCosts = (next: MasterCostRecord[]) => {
    setMasterCosts(next);
    saveMasterCosts(next);
  };

  const handleSaveItemToMaster = (item: CostItem) => {
    if (!item.name.trim()) return;
    const record: MasterCostRecord = {
      id: createId("mc"),
      name: item.name.trim(),
      category: item.category,
      unit: item.unit || "cái",
      unit_price: item.unit_price,
      currency: item.currency,
      wastage_percent: item.wastage_percent,
      shipping_mode: item.shipping_mode,
      warehousing_mode: item.warehousing_mode,
      updatedAt: new Date().toISOString(),
    };
    const next = [record, ...masterCosts];
    handleChangeMasterCosts(next);
    showToast(`Đã lưu "${record.name}" vào Kho giá đầu vào.`);
  };

  const handleAddMasterToCosting = (record: MasterCostRecord) => {
    const newItem: CostItem = {
      id: createId("cost"),
      name: record.name,
      category: record.category,
      unit: record.unit,
      quantity: 1,
      unit_price: record.unit_price,
      currency: record.currency,
      wastage_percent: record.wastage_percent,
      shipping_mode: record.shipping_mode,
      warehousing_mode: record.warehousing_mode,
    };
    setItems((prev) => [...prev, newItem]);
    showToast(`Đã thêm "${record.name}" vào bảng tính giá thành.`);
  };

  const summary = useMemo(
    () =>
      calculateCostingSummary(
        items,
        simulation,
        settings.quoteCurrency,
        settings.exchangeRates
      ),
    [items, simulation, settings.quoteCurrency, settings.exchangeRates]
  );

  const sanitizedQuote = useMemo(
    () =>
      buildSanitizedQuotePayload(
        customer,
        summary,
        simulation,
        settings.language
      ),
    [customer, summary, simulation, settings.language]
  );

  const handleSaveCurrentToHistory = () => {
    const record: SavedQuoteRecord = {
      id: createId("hist"),
      title: customer.productName.trim() || "Báo giá chưa đặt tên",
      savedAt: new Date().toISOString(),
      quoteCurrency: settings.quoteCurrency,
      language: settings.language,
      items,
      simulation,
      customer,
      grandTotal: sanitizedQuote.grandTotal,
      unitSellPrice: sanitizedQuote.items[0]?.unitPrice ?? 0,
    };
    const next = [record, ...history];
    setHistory(next);
    saveQuoteHistory(next);
    showToast("Đã lưu bảng tính vào Lịch sử Báo giá.");
  };

  const handleLoadQuote = (rec: SavedQuoteRecord) => {
    setItems(rec.items);
    setSimulation(rec.simulation);
    setCustomer(rec.customer);
    const nextSettings = {
      ...settings,
      quoteCurrency: rec.quoteCurrency,
      language: rec.language,
    };
    setSettings(nextSettings);
    saveSettings(nextSettings);
    showToast(`Đã mở lại báo giá "${rec.title}".`);
  };

  const handleCloneQuote = (rec: SavedQuoteRecord) => {
    const suffix = String(history.length + 1).padStart(3, "0");
    setItems(rec.items.map((i) => ({ ...i, id: createId("cost") })));
    setSimulation({ ...rec.simulation });
    setCustomer({
      ...rec.customer,
      companyName: `${rec.customer.companyName} (Bản sao)`,
      quoteNo: `SQ-${new Date().getFullYear()}-${suffix}`,
      quoteDate: getTodayISO(),
      validUntil: addDaysISO(15),
    });
    showToast(`Đã nhân bản báo giá "${rec.title}" cho khách mới.`);
  };

  const handleDeleteHistory = (id: string) => {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    saveQuoteHistory(next);
  };

  const handleImportBackup = (data: {
    masterCosts?: MasterCostRecord[];
    history?: SavedQuoteRecord[];
  }) => {
    if (Array.isArray(data.masterCosts)) {
      handleChangeMasterCosts(data.masterCosts);
    }
    if (Array.isArray(data.history)) {
      setHistory(data.history);
      saveQuoteHistory(data.history);
    }
    showToast("Đã khôi phục dữ liệu từ tệp sao lưu .json.");
  };

  return (
    <div className="min-h-screen bg-slate-100/80 text-slate-900 print:bg-white">
      {/* Sticky Enterprise Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-slate-900">
                  SmartQuote AI
                </h1>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-blue-700">
                  Landed Cost &amp; Quotation
                </span>
              </div>
              <p className="text-xs text-slate-500">
                1 USD = {settings.exchangeRates.USD.toLocaleString("vi-VN")} ₫ • 1
                CNY = {settings.exchangeRates.CNY.toLocaleString("vi-VN")} ₫ •
                Tiền tệ báo giá:{" "}
                <strong className="font-mono text-slate-800">
                  {settings.quoteCurrency}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Language Switch */}
            <div
              role="group"
              aria-label="Ngôn ngữ xuất báo giá"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => handleToggleLanguage("vi")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium transition ${
                  settings.language === "vi"
                    ? "bg-white text-blue-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Tiếng Việt
              </button>
              <button
                type="button"
                onClick={() => handleToggleLanguage("vi-zh")}
                className={`rounded-lg px-2.5 py-1.5 font-medium transition ${
                  settings.language === "vi-zh"
                    ? "bg-white text-blue-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Song ngữ Việt – Trung
              </button>
            </div>

            {/* API Key Status + Settings Button */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                settings.apiKey
                  ? "border-slate-200 bg-white text-slate-800 hover:border-blue-300 hover:bg-blue-50/40"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
              }`}
            >
              <Settings className="h-4 w-4 text-blue-700" />
              <span>Cài đặt API &amp; Tỷ giá</span>
              {settings.apiKey ? (
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[10px]">
                  Chưa có Key
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 print:max-w-none print:p-0">
        <div className="print:hidden">
          <AiCostExtractor
            settings={settings}
            onOpenSettings={() => setSettingsOpen(true)}
            onImportToCosting={(newItems) => {
              setItems((prev) => [...prev, ...newItems]);
              showToast(`Đã đưa ${newItems.length} hạng mục vào bảng tính.`);
            }}
          />
        </div>

        <div className="print:hidden">
          <CostingWorkspace
            items={items}
            simulation={simulation}
            summary={summary}
            quoteCurrency={settings.quoteCurrency}
            rates={settings.exchangeRates}
            masterCosts={masterCosts}
            onChangeItems={setItems}
            onChangeSimulation={setSimulation}
            onSaveToMaster={handleSaveItemToMaster}
          />
        </div>

        <div className="print:hidden">
          <LocalDataPanel
            masterCosts={masterCosts}
            history={history}
            onChangeMasterCosts={handleChangeMasterCosts}
            onAddMasterToCosting={handleAddMasterToCosting}
            onSaveCurrentToHistory={handleSaveCurrentToHistory}
            onLoadQuote={handleLoadQuote}
            onCloneQuote={handleCloneQuote}
            onDeleteHistory={handleDeleteHistory}
            onImportBackup={handleImportBackup}
          />
        </div>

        <QuoteExportPanel
          customer={customer}
          onChangeCustomer={setCustomer}
          language={settings.language}
          items={items}
          simulation={simulation}
          summary={summary}
          rates={settings.exchangeRates}
          sanitizedQuote={sanitizedQuote}
          storedTemplate={storedTemplate}
          onChangeStoredTemplate={setStoredTemplate}
        />
      </main>

      {/* Floating toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg print:hidden"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Settings Dialog */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
