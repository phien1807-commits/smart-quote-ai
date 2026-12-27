"use client";

import React from "react";
import { Globe, RefreshCw, Settings } from "lucide-react";
import type { AppSettings, Currency, QuoteLanguage } from "@/types";

export type WizardStep = 1 | 2 | 3;

interface GlacierHeaderProps {
  settings: AppSettings;
  activeStep: WizardStep;
  updatingRates: boolean;
  onRefreshRates: () => void;
  onChangeStep: (step: WizardStep) => void;
  onChangeCurrency: (currency: Currency) => void;
  onToggleLanguage: (lang: QuoteLanguage) => void;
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
  onRefreshRates,
  onChangeStep,
  onChangeCurrency,
  onToggleLanguage,
  onOpenSettings,
}: GlacierHeaderProps) {
  return (
    <header
      aria-label="Thanh điều hướng SmartQuote AI"
      className="sticky top-0 z-40 border-b border-[#DDD8CE] bg-[#F6F4EF]/95 backdrop-blur-md print:hidden"
    >
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-4 py-3 sm:px-6">
        {/* Left: Calm wordmark + Primary 3-step ledger navigation */}
        <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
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
                  className={`relative rounded-lg px-3 py-1.5 text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14534B] ${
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

        {/* Right: Shared scope controls in one calm row */}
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

          {/* Settings */}
          <button
            type="button"
            onClick={onOpenSettings}
            title="Cài đặt Gemini API Key & Tỷ giá"
            aria-label="Mở cài đặt API và tỷ giá"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14534B] ${
              settings.apiKey
                ? "border-[#DDD8CE] bg-white text-[#171614] hover:bg-[#EFECE4]"
                : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
            }`}
          >
            <Settings aria-hidden="true" className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Cài đặt</span>
          </button>
        </div>
      </div>
    </header>
  );
}
