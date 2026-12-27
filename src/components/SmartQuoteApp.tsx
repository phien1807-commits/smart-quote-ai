"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { fetchLiveExchangeRates } from "@/lib/exchangeRateService";
import { AI_PROVIDERS, fetchProviderModels } from "@/lib/geminiExtractor";
import type {
  AiProvider,
  AppSettings,
  CostItem,
  Currency,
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
import { GlacierHeader, type WizardStep } from "./GlacierHeader";
import { UserGuideModal } from "./UserGuideModal";
import { StickySummaryBar } from "./StickySummaryBar";

const INITIAL_COST_ITEMS: CostItem[] = [
  {
    id: "init_1",
    name: "Sợi dọc Polyester 75D/72F",
    category: "raw_material",
    unit: "kg",
    quantity: 0.12,
    unit_price: 52000,
    currency: "VND",
    wastage_percent: 3,
  },
  {
    id: "init_2",
    name: "Sợi ngang Spandex 40D + Poly 100D",
    category: "raw_material",
    unit: "kg",
    quantity: 0.08,
    unit_price: 22.5,
    currency: "CNY",
    wastage_percent: 4,
  },
  {
    id: "init_3",
    name: "Chi phí dệt vải Satin (máy dệt thoi)",
    category: "processing",
    unit: "mét",
    quantity: 1,
    unit_price: 8500,
    currency: "VND",
    wastage_percent: 0,
  },
  {
    id: "init_4",
    name: "Nhuộm + Hóa chất nhuộm & Phụ liệu cầm màu / giữ màu",
    category: "processing",
    unit: "mét",
    quantity: 1,
    unit_price: 9200,
    currency: "VND",
    wastage_percent: 0,
  },
  {
    id: "init_5",
    name: "Hậu chỉnh lý giặt mềm & định hình nhiệt",
    category: "processing",
    unit: "mét",
    quantity: 1,
    unit_price: 3500,
    currency: "VND",
    wastage_percent: 0,
  },
  {
    id: "init_6",
    name: "Vận chuyển & thủ tục ra cảng (FOB)",
    category: "shipping",
    unit: "chuyến",
    quantity: 1,
    unit_price: 3800000,
    currency: "VND",
    wastage_percent: 0,
    shipping_mode: "per_batch",
  },
  {
    id: "init_7",
    name: "Khấu hao máy dệt / máy nhuộm & bảo trì",
    category: "warehousing",
    unit: "ngày",
    quantity: 5,
    unit_price: 650000,
    currency: "VND",
    wastage_percent: 0,
    warehousing_mode: "duration",
  },
];

const INITIAL_SIMULATION: SimulationParams = {
  moq: 1000,
  formula: "margin",
  targetProfitPercent: 22,
  vatPercent: 8,
  discountPercent: 0,
  pricingTerm: "FOB",
  finishingType: "regular",
  swatchSurchargePercent: 25,
};

function createDefaultCustomer(): QuoteCustomerInfo {
  return {
    companyName: "Công ty TNHH May Mặc Xuất Khẩu An Thịnh",
    contactPerson: "Ms. Trần Thảo Vy",
    quoteNo: `SQ-${new Date().getFullYear()}-001`,
    quoteDate: getTodayISO(),
    validUntil: addDaysISO(15),
    paymentTerms: "Đặt cọc 30% khi xác nhận đơn hàng, 70% trước khi giao hàng.",
    deliveryTerms: "FOB Cảng Cát Lái / EXW tại xưởng trong vòng 12–15 ngày.",
    productCode: "SAT-75100-01",
    companyCode: "CMP-VN08",
    productName: "Vải Satin",
    productNameZh: "弹力色丁面料",
    yarnSpec: "75D×100D (Sợi dọc Poly 75D + Sợi ngang Poly/Spandex)",
    fabricComposition: "97% Polyester, 3% Spandex",
    fabricWidth: "150 cm",
    fabricWeight: "185 GSM",
    finishingDetails: "Giặt mềm, cầm màu, định hình nhiệt chống co rút",
    productSpec: "Khổ 150cm",
    productUnit: "Mét",
    notes: "Giá có hiệu lực trong vòng 15 ngày kể từ ngày tính giá.",
    senderCompany: "CÔNG TY TNHH DỆT NHUỘM SMARTQUOTE",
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
  const [updatingRates, setUpdatingRates] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [activeStep, setActiveStep] = useState<WizardStep>(2);
  const [currencyHighlighted, setCurrencyHighlighted] = useState(false);
  const currencyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshModelsForProvider = async (
    provider: AiProvider,
    keyOverride?: string
  ) => {
    const key = (keyOverride ?? settings.apiKeys[provider] ?? "").trim();
    if (!key) {
      showToast(
        `Chưa có API Key cho ${AI_PROVIDERS[provider].name}. Bấm nút "API Key" để nhập.`
      );
      setSettingsOpen(true);
      return;
    }

    setLoadingModels(true);
    try {
      const models = await fetchProviderModels(provider, key);
      setSettings((prev) => {
        const currentSelected = prev.selectedModels[provider];
        const stillExists = models.some((m) => m.id === currentSelected);
        const next: AppSettings = {
          ...prev,
          provider,
          discoveredModels: {
            ...prev.discoveredModels,
            [provider]: models,
          },
          selectedModels: {
            ...prev.selectedModels,
            [provider]: stillExists ? currentSelected : (models[0]?.id ?? ""),
          },
        };
        saveSettings(next);
        return next;
      });
      showToast(
        `Đã tải ${models.length} model từ ${AI_PROVIDERS[provider].name}.`
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : `Không thể tải danh sách model từ ${AI_PROVIDERS[provider].name}.`
      );
    } finally {
      setLoadingModels(false);
    }
  };

  const handleChangeProvider = (provider: AiProvider) => {
    const next: AppSettings = { ...settings, provider };
    setSettings(next);
    saveSettings(next);

    // If this provider has an API key but no cached models yet, discover automatically
    const key = next.apiKeys[provider]?.trim();
    const cached = next.discoveredModels[provider] ?? [];
    if (key && cached.length === 0) {
      void refreshModelsForProvider(provider, key);
    }
  };

  const handleChangeModel = (modelId: string) => {
    const next: AppSettings = {
      ...settings,
      selectedModels: {
        ...settings.selectedModels,
        [settings.provider]: modelId,
      },
    };
    setSettings(next);
    saveSettings(next);
  };

  const handleRefreshModels = () => {
    void refreshModelsForProvider(settings.provider);
  };

  const triggerCurrencyHighlight = () => {
    setCurrencyHighlighted(true);
    if (currencyTimerRef.current) clearTimeout(currencyTimerRef.current);
    currencyTimerRef.current = setTimeout(() => {
      setCurrencyHighlighted(false);
    }, 2600);
  };

  useEffect(() => {
    return () => {
      if (currencyTimerRef.current) clearTimeout(currencyTimerRef.current);
    };
  }, []);

  const handleChangeCurrency = (currency: Currency) => {
    if (currency === settings.quoteCurrency) return;
    const next: AppSettings = { ...settings, quoteCurrency: currency };
    setSettings(next);
    saveSettings(next);
    triggerCurrencyHighlight();
    showToast(`Đã đổi tiền tệ báo giá sang ${currency}.`);
  };

  const handleRefreshRates = async () => {
    setUpdatingRates(true);
    try {
      const result = await fetchLiveExchangeRates();
      const next: AppSettings = {
        ...settings,
        exchangeRates: result.rates,
        ratesUpdatedAt: result.updatedAt,
        ratesSource: result.source,
      };
      setSettings(next);
      saveSettings(next);
      showToast(
        `Đã cập nhật tỷ giá: 1 USD = ${result.rates.USD.toLocaleString("vi-VN")} ₫ • 1 CNY = ${result.rates.CNY.toLocaleString("vi-VN")} ₫`
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Không thể cập nhật tỷ giá trực tuyến."
      );
    } finally {
      setUpdatingRates(false);
    }
  };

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
    const currencyChanged = next.quoteCurrency !== settings.quoteCurrency;
    setSettings(next);
    saveSettings(next);
    if (currencyChanged) {
      triggerCurrencyHighlight();
    }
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
    setSimulation({ ...INITIAL_SIMULATION, ...rec.simulation });
    setCustomer({ ...createDefaultCustomer(), ...rec.customer });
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
    setSimulation({ ...INITIAL_SIMULATION, ...rec.simulation });
    setCustomer({
      ...createDefaultCustomer(),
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

  const goToStep = (step: WizardStep) => {
    setActiveStep(step);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStickyExportClick = () => {
    if (activeStep !== 3) {
      goToStep(3);
      return;
    }
    document
      .getElementById("export-actions-box")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="min-h-screen bg-[#F6F4EF] pb-24 text-[#171614] print:bg-white print:pb-0">
      {/* Unified Ledger Top Navigation */}
      <GlacierHeader
        settings={settings}
        activeStep={activeStep}
        updatingRates={updatingRates}
        loadingModels={loadingModels}
        onRefreshRates={handleRefreshRates}
        onChangeStep={setActiveStep}
        onChangeCurrency={handleChangeCurrency}
        onToggleLanguage={handleToggleLanguage}
        onChangeProvider={handleChangeProvider}
        onChangeModel={handleChangeModel}
        onRefreshModels={handleRefreshModels}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Main Content — Start directly inside the task */}
      <main id="top" className="mx-auto max-w-[1400px] space-y-6 px-4 py-6 sm:px-6 print:max-w-none print:p-0">
        {/* STEP 1: AI Cost Extractor + Local Master Costing & History */}
        {activeStep === 1 && (
          <div className="space-y-6 print:hidden">
            <AiCostExtractor
              settings={settings}
              onOpenSettings={() => setSettingsOpen(true)}
              onImportToCosting={(newItems) => {
                setItems((prev) => [...prev, ...newItems]);
                setActiveStep(2);
                window.scrollTo({ top: 0, behavior: "smooth" });
                showToast(
                  `Đã đưa ${newItems.length} hạng mục vào bảng tính.`
                );
              }}
            />

            <LocalDataPanel
              masterCosts={masterCosts}
              history={history}
              onChangeMasterCosts={handleChangeMasterCosts}
              onAddMasterToCosting={handleAddMasterToCosting}
              onSaveCurrentToHistory={handleSaveCurrentToHistory}
              onLoadQuote={(rec) => {
                handleLoadQuote(rec);
                goToStep(2);
              }}
              onCloneQuote={(rec) => {
                handleCloneQuote(rec);
                goToStep(2);
              }}
              onDeleteHistory={handleDeleteHistory}
              onImportBackup={handleImportBackup}
            />

            <div className="flex justify-end border-t border-[#DDD8CE] pt-4">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#14534B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0F3F39]"
              >
                Tính giá &amp; Lợi nhuận
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Costing Engine & Real-time Profit Simulator */}
        {activeStep === 2 && (
          <div className="space-y-6 print:hidden">
            <CostingWorkspace
              items={items}
              simulation={simulation}
              summary={summary}
              quoteCurrency={settings.quoteCurrency}
              rates={settings.exchangeRates}
              masterCosts={masterCosts}
              productUnit={customer.productUnit}
              onChangeProductUnit={(unit) =>
                setCustomer((prev) => ({ ...prev, productUnit: unit }))
              }
              onChangeItems={setItems}
              onChangeSimulation={setSimulation}
              onSaveToMaster={handleSaveItemToMaster}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DDD8CE] pt-4">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DDD8CE] bg-white px-4 py-2 text-xs font-medium text-[#171614] transition-colors hover:bg-[#EFECE4]"
              >
                <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                Nhập liệu &amp; Kho giá
              </button>
              <button
                type="button"
                onClick={() => goToStep(3)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#14534B] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0F3F39]"
              >
                Xem trước &amp; Xuất báo giá
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Company .docx Template, Live A4 Preview & Export */}
        {activeStep === 3 && (
          <div className="space-y-6">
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
              currencyHighlighted={currencyHighlighted}
            />

            <div className="flex justify-start border-t border-[#DDD8CE] pt-4 print:hidden">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DDD8CE] bg-white px-4 py-2 text-xs font-medium text-[#171614] transition-colors hover:bg-[#EFECE4]"
              >
                <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
                Quay lại bảng tính giá
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Footer with ? Detailed User Guide Button */}
      <UserGuideModal />

      {/* Always-visible Sticky Summary Bar */}
      <StickySummaryBar
        summary={summary}
        quoteCurrency={settings.quoteCurrency}
        productUnit={customer.productUnit}
        activeStep={activeStep}
        onGoToExport={handleStickyExportClick}
      />

      {/* Floating toast notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-20 z-50 inline-flex items-center gap-2 rounded-lg bg-[#171614] px-4 py-2.5 text-xs font-medium text-[#F6F4EF] shadow-lg print:hidden"
        >
          <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-emerald-400" />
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
