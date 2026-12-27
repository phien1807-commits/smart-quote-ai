"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  FileOutput,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { fetchLiveExchangeRates } from "@/lib/exchangeRateService";
import type {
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
  const [updatingRates, setUpdatingRates] = useState(false);
  const [activeStep, setActiveStep] = useState<WizardStep>(2);
  const [currencyHighlighted, setCurrencyHighlighted] = useState(false);
  const currencyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    <div className="min-h-screen bg-[#F8FAFC] pb-24 text-[#020617] print:bg-white print:pb-0">
      {/* Sticky Glacier Header (frosted-glass shrinking bar) */}
      <GlacierHeader
        settings={settings}
        activeStep={activeStep}
        onChangeStep={setActiveStep}
        onChangeCurrency={handleChangeCurrency}
        onToggleLanguage={handleToggleLanguage}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Main Content */}
      <main id="top" className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6 print:max-w-none print:p-0">
        {/* Swiss Enterprise Live Telemetry Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.04)] print:hidden">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E8ECF1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F172A]">
              USD/VND {settings.exchangeRates.USD.toLocaleString("vi-VN")} ₫
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E8ECF1] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F172A]">
              CNY/VND {settings.exchangeRates.CNY.toLocaleString("vi-VN")} ₫
            </span>
            <button
              type="button"
              disabled={updatingRates}
              onClick={handleRefreshRates}
              title={
                settings.ratesUpdatedAt
                  ? `Cập nhật gần nhất: ${new Date(settings.ratesUpdatedAt).toLocaleString("vi-VN")} (${settings.ratesSource ?? "live"})`
                  : "Bấm để tự động lấy tỷ giá USD & CNY hiện tại"
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[#0369A1]/25 bg-[#0369A1]/5 px-2.5 py-1 text-[11px] font-semibold text-[#0369A1] transition-colors duration-200 hover:bg-[#0369A1]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1] disabled:opacity-60"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-3 w-3 ${updatingRates ? "animate-spin" : ""}`}
              />
              {updatingRates ? "Đang cập nhật..." : "Cập nhật tỷ giá"}
            </button>
            {settings.ratesUpdatedAt && (
              <span className="hidden text-[11px] text-[#475569] md:inline">
                Cập nhật {new Date(settings.ratesUpdatedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#475569]">
              Báo giá:{" "}
              <strong className="font-mono font-bold text-[#0F172A]">
                {settings.quoteCurrency}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">|</span>
            <span className="text-[#475569]">
              Ngôn ngữ:{" "}
              <strong className="font-semibold text-[#0F172A]">
                {settings.language === "vi" ? "Tiếng Việt" : "Song ngữ Việt – Trung"}
              </strong>
            </span>
          </div>
        </div>

        {/* 3-Step Clean Wizard Navigation */}
        <nav
          aria-label="Quy trình lập báo giá 3 bước"
          className="grid grid-cols-1 gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:grid-cols-3 print:hidden"
        >
          {(
            [
              {
                step: 1 as WizardStep,
                title: "Bước 1: Nhập liệu & Kho giá",
                desc: `AI bóc tách • ${masterCosts.length} giá mẫu • ${history.length} lịch sử`,
                icon: <Sparkles aria-hidden="true" className="h-4 w-4 shrink-0" />,
              },
              {
                step: 2 as WizardStep,
                title: "Bước 2: Tính giá & Lợi nhuận",
                desc: `${items.length} hạng mục • MOQ ${simulation.moq.toLocaleString("vi-VN")}`,
                icon: <Calculator aria-hidden="true" className="h-4 w-4 shrink-0" />,
              },
              {
                step: 3 as WizardStep,
                title: "Bước 3: Xem trước & Xuất file",
                desc: `Word / Excel / PDF • ${settings.quoteCurrency}`,
                icon: <FileOutput aria-hidden="true" className="h-4 w-4 shrink-0" />,
              },
            ]
          ).map((tab) => {
            const isActive = activeStep === tab.step;
            return (
              <button
                key={tab.step}
                type="button"
                aria-current={isActive ? "step" : undefined}
                onClick={() => setActiveStep(tab.step)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0369A1] ${
                  isActive
                    ? "bg-[#0F172A] text-white shadow-xs"
                    : "bg-transparent text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    isActive
                      ? "bg-white/15 text-white"
                      : "bg-[#E8ECF1] text-[#0F172A]"
                  }`}
                >
                  {tab.icon}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold">
                    {tab.title}
                  </span>
                  <span
                    className={`block truncate text-[11px] ${
                      isActive ? "text-slate-300" : "text-[#475569]"
                    }`}
                  >
                    {tab.desc}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        {/* STEP 1: AI Cost Extractor + Local Master Costing & History */}
        {activeStep === 1 && (
          <div className="space-y-5 print:hidden">
            <AiCostExtractor
              settings={settings}
              onOpenSettings={() => setSettingsOpen(true)}
              onImportToCosting={(newItems) => {
                setItems((prev) => [...prev, ...newItems]);
                setActiveStep(2);
                window.scrollTo({ top: 0, behavior: "smooth" });
                showToast(
                  `Đã đưa ${newItems.length} hạng mục vào bảng tính (Bước 2).`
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

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0369A1] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#075985]"
              >
                Sang Bước 2: Tính giá &amp; Lợi nhuận
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Costing Engine & Real-time Profit Simulator */}
        {activeStep === 2 && (
          <div className="space-y-5 print:hidden">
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

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => goToStep(1)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                Quay lại Bước 1: Nhập liệu
              </button>
              <button
                type="button"
                onClick={() => goToStep(3)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0369A1] px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#075985]"
              >
                Sang Bước 3: Xem trước &amp; Xuất báo giá
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Company .docx Template, Live A4 Preview & Export */}
        {activeStep === 3 && (
          <div className="space-y-5">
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

            <div className="flex justify-start print:hidden">
              <button
                type="button"
                onClick={() => goToStep(2)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                Quay lại Bước 2: Chỉnh giá &amp; Lợi nhuận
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
        activeStep={activeStep}
        onGoToExport={handleStickyExportClick}
      />

      {/* Floating toast notification (positioned above StickySummaryBar) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-20 z-50 inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white shadow-lg print:hidden"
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
