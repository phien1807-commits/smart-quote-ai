"use client";

import React from "react";
import { Globe, RefreshCw, Settings } from "lucide-react";
import type { AiProvider, AppSettings, Currency, QuoteLanguage } from "@/types";
import { AI_PROVIDER_LIST } from "@/lib/geminiExtractor";

export type WizardStep = 1 | 2 | 3;

interface GlacierHeaderProps {
  settings: AppSettings;
  activeStep: WizardStep;
  updatingRates: boolean;
  loadingModels: boolean;
  onRefreshRates: () => void;
  onChangeStep: (step: WizardStep) => void;
  onChangeCurrency: (currency: Currency) => void;
  onToggleLanguage: (lang: QuoteLanguage) => void;
  onChangeProvider: (provider: AiProvider) => void;
  onChangeModel: (modelId: string) => void;
  onRefreshModels: () => void;
  onOpenSettings: () => void;
}

const STEP_ITEMS: { step: WizardStep; label: string }[] = [
  { step: 1, label: "Nhập liệu & Kho giá" },
  { step: 2, label: "Tính giá & Lợi nhuận" },
  { step: 3, label: "Xem trước & Xuất file" },
];

const CURRENCIES: Currency[] = ["VND", "USD", "CNY"];

export function GlacierHeader({
  settings,
  activeStep,
  updatingRates,
  loadingModels,
  onRefreshRates,
  onChangeStep,
  onChangeCurrency,
  onToggleLanguage,
  onChangeProvider,
  onChangeModel,
  onRefreshModels,
  onOpenSettings,
}: GlacierHeaderProps) {
  const activeKey = settings.apiKeys[settings.provider] ?? "";
  const availableModels = settings.discoveredModels[settings.provider] ?? [];
  const selectedModel = settings.selectedModels[settings.provider] ?? "";

  return (
    <header
      aria-label="Thanh điều hướng SmartQuote AI"
      className="sticky top-0 z-40 border-b border-[#DDD8CE] bg-[#F6F4EF]/95 backdrop-blur-md print:hidden"
    >
      {/* Row 1: Brand, 3-step tabs, Rates, Currency, Language */}
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <button
            type="button"
            onClick={() => {
              onChangeStep(2);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="text-left text-[15px] font-semibold tracking-tight text-[#171614] transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#14534B]"
          >
            SmartQuote AI
          </button>

          <nav
            aria-label="Quy trình lập báo giá"
            className="flex items-center gap-1"
          >
            {STEP_ITEMS.map((item) => {
              const isActive = activeStep === item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  aria-current={isActive ? "step" : undefined}
                  onClick={() => {
                    onChangeStep(item.step);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className={`rounded-lg px-3 py-1.5 text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14534B] ${
                    isActive
                      ? "bg-[#171614] font-medium text-[#F6F4EF]"
                      : "font-normal text-[#5C5852] hover:bg-[#EFECE4] hover:text-[#171614]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Live Rate Readout + 1-click Refresh */}
          <button
            type="button"
            disabled={updatingRates}
            onClick={onRefreshRates}
            title={
              settings.ratesUpdatedAt
                ? `Cập nhật gần nhất: ${new Date(settings.ratesUpdatedAt).toLocaleString("vi-VN")} (${settings.ratesSource ?? "live"}). Bấm để làm mới.`
                : "Bấm để tự động cập nhật tỷ giá USD & CNY"
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD8CE] bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#5C5852] transition-colors duration-150 hover:border-[#14534B]/40 hover:text-[#171614] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14534B] disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-3 w-3 text-[#14534B] ${
                updatingRates ? "animate-spin" : ""
              }`}
            />
            <span className="tabular-nums">
              USD {settings.exchangeRates.USD.toLocaleString("vi-VN")}
            </span>
            <span aria-hidden="true" className="text-[#DDD8CE]">
              /
            </span>
            <span className="tabular-nums">
              CNY {settings.exchangeRates.CNY.toLocaleString("vi-VN")}
            </span>
          </button>

          {/* 1-Click Currency Switcher */}
          <div
            role="group"
            aria-label="Đơn vị tiền tệ báo giá"
            className="inline-flex items-center rounded-lg border border-[#DDD8CE] bg-[#EFECE4] p-0.5"
          >
            {CURRENCIES.map((cur) => (
              <button
                key={cur}
                type="button"
                aria-pressed={settings.quoteCurrency === cur}
                onClick={() => onChangeCurrency(cur)}
                className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#14534B] ${
                  settings.quoteCurrency === cur
                    ? "bg-white text-[#171614] shadow-[0_1px_2px_rgba(23,22,20,0.08)]"
                    : "text-[#5C5852] hover:text-[#171614]"
                }`}
              >
                {cur}
              </button>
            ))}
          </div>

          {/* Language Toggle */}
          <button
            type="button"
            onClick={() =>
              onToggleLanguage(settings.language === "vi" ? "vi-zh" : "vi")
            }
            title="Chuyển ngôn ngữ xuất báo giá (Tiếng Việt / Song ngữ Việt – Trung)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD8CE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#171614] transition-colors duration-150 hover:bg-[#EFECE4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14534B]"
          >
            <Globe aria-hidden="true" className="h-3.5 w-3.5 text-[#5C5852]" />
            <span>{settings.language === "vi" ? "VI" : "VI–ZH"}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Dynamic AI Provider & Model Discovery Bar (Gear + Provider + Model + Refresh) */}
      <div className="border-t border-[#DDD8CE]/80 bg-[#EFECE4]/65">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2 px-4 py-2 sm:px-6">
          {/* 1. Settings Gear Button */}
          <button
            type="button"
            onClick={onOpenSettings}
            title="Cài đặt API Key (Gemini / Groq / OpenAI / OpenRouter) & Tỷ giá"
            aria-label="Mở cài đặt API Key và tỷ giá"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14534B] ${
              activeKey.trim()
                ? "border-[#DDD8CE] bg-white text-[#171614] hover:bg-[#F6F4EF]"
                : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
            }`}
          >
            <Settings aria-hidden="true" className="h-3.5 w-3.5" />
            <span>API Key</span>
          </button>

          {/* 2. Provider Selector */}
          <label className="sr-only" htmlFor="header-ai-provider">
            Chọn AI Provider
          </label>
          <select
            id="header-ai-provider"
            value={settings.provider}
            onChange={(e) => onChangeProvider(e.target.value as AiProvider)}
            className="rounded-lg border border-[#DDD8CE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#171614] focus:border-[#14534B] focus:outline-none"
          >
            {AI_PROVIDER_LIST.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {/* 3. Dynamic Model Selector (100% from live API Key) */}
          <label className="sr-only" htmlFor="header-ai-model">
            Chọn Model AI
          </label>
          <select
            id="header-ai-model"
            value={selectedModel}
            disabled={availableModels.length === 0}
            onChange={(e) => onChangeModel(e.target.value)}
            className="min-w-[220px] flex-1 rounded-lg border border-[#DDD8CE] bg-white px-2.5 py-1.5 font-mono text-xs text-[#171614] focus:border-[#14534B] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F6F4EF] disabled:text-[#5C5852] sm:max-w-[420px]"
          >
            {availableModels.length === 0 ? (
              <option value="">
                Vui lòng nhập API Key &amp; bấm Làm mới Model
              </option>
            ) : (
              availableModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))
            )}
          </select>

          {/* 4. Refresh Models Button */}
          <button
            type="button"
            disabled={loadingModels}
            onClick={onRefreshModels}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#14534B]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#14534B] transition-colors duration-150 hover:bg-[#14534B] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14534B] disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${loadingModels ? "animate-spin" : ""}`}
            />
            <span>{loadingModels ? "Đang tải..." : "Làm mới Model"}</span>
          </button>

          {availableModels.length > 0 && (
            <span className="hidden text-[11px] text-[#5C5852] md:inline">
              {availableModels.length} model khả dụng
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
