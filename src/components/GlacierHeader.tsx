"use client";

import React, { useEffect, useState } from "react";
import { Aperture, ArrowUpRight, Globe, Settings, Sparkles } from "lucide-react";
import type { AppSettings, Currency, QuoteLanguage } from "@/types";

export type WizardStep = 1 | 2 | 3;

interface GlacierHeaderProps {
  settings: AppSettings;
  activeStep: WizardStep;
  onChangeStep: (step: WizardStep) => void;
  onChangeCurrency: (currency: Currency) => void;
  onToggleLanguage: (lang: QuoteLanguage) => void;
  onOpenSettings: () => void;
}

const STEP_LABELS: { step: WizardStep; short: string }[] = [
  { step: 1, short: "1. Nhập liệu" },
  { step: 2, short: "2. Tính giá" },
  { step: 3, short: "3. Xuất báo giá" },
];

const CURRENCIES: Currency[] = ["VND", "USD", "CNY"];

export function GlacierHeader({
  settings,
  activeStep,
  onChangeStep,
  onChangeCurrency,
  onToggleLanguage,
  onOpenSettings,
}: GlacierHeaderProps) {
  const [small, setSmall] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setSmall(window.scrollY > 30);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleNextStep = () => {
    const next: WizardStep = activeStep === 3 ? 1 : ((activeStep + 1) as WizardStep);
    onChangeStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="fg-glacier-wrap print:hidden">
      <header
        data-small={small}
        aria-label="Thanh điều hướng SmartQuote AI"
        className="fg-glacier-bar"
      >
        <button
          type="button"
          onClick={() => {
            onChangeStep(2);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="fg-glacier-brand"
          aria-label="SmartQuote AI"
        >
          <Aperture aria-hidden="true" size={18} className="shrink-0 text-white" />
          <span className="truncate font-semibold tracking-tight text-white">
            SmartQuote AI
          </span>
        </button>

        {/* Quick step switcher on desktop when expanded */}
        {!small && (
          <nav
            aria-label="Các bước lập báo giá"
            className="hidden items-center gap-1 lg:flex"
          >
            {STEP_LABELS.map((item) => (
              <button
                key={item.step}
                type="button"
                aria-current={activeStep === item.step ? "step" : undefined}
                onClick={() => {
                  onChangeStep(item.step);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  activeStep === item.step
                    ? "bg-white/20 text-white"
                    : "text-white/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                {item.short}
              </button>
            ))}
          </nav>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          {/* 1-Click Currency Switcher (VND / USD / CNY) */}
          <div
            role="group"
            aria-label="Đơn vị tiền tệ báo giá"
            className="inline-flex items-center rounded-lg border border-white/20 bg-white/10 p-0.5"
          >
            {CURRENCIES.map((cur) => (
              <button
                key={cur}
                type="button"
                aria-pressed={settings.quoteCurrency === cur}
                onClick={() => onChangeCurrency(cur)}
                className={`rounded-md px-1.5 py-1 font-mono text-[11px] font-semibold transition sm:px-2 ${
                  settings.quoteCurrency === cur
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-white/80 hover:text-white"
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
            title="Chuyển ngôn ngữ báo giá (Tiếng Việt / Song ngữ Việt – Trung)"
            aria-label={`Ngôn ngữ báo giá: ${
              settings.language === "vi"
                ? "Tiếng Việt"
                : "Song ngữ Việt – Trung"
            }`}
            className="fg-glacier-icon-btn"
          >
            <Globe aria-hidden="true" size={14} />
            <span className="hidden sm:inline">
              {settings.language === "vi" ? "VI" : "VI–ZH"}
            </span>
          </button>

          {/* Settings Gear Button */}
          <button
            type="button"
            onClick={onOpenSettings}
            title="Cài đặt Gemini API Key & Tỷ giá"
            aria-label="Mở cài đặt API và tỷ giá"
            className={`fg-glacier-icon-btn ${
              !settings.apiKey ? "ring-1 ring-amber-300/70" : ""
            }`}
          >
            <Settings aria-hidden="true" size={14} />
            {settings.apiKey ? (
              <Sparkles
                aria-hidden="true"
                size={12}
                className="hidden text-emerald-300 sm:inline"
              />
            ) : (
              <span className="hidden text-[10px] font-semibold text-amber-200 md:inline">
                Key
              </span>
            )}
          </button>

          {/* Primary Glacier Step CTA */}
          <button
            type="button"
            onClick={handleNextStep}
            className="fg-glacier-cta"
            aria-label={
              activeStep === 3
                ? "Quay lại bước 1: Nhập liệu"
                : `Sang bước ${activeStep + 1}`
            }
          >
            <span>{activeStep === 3 ? "Bước 1" : "Tiếp"}</span>
            <ArrowUpRight aria-hidden="true" size={14} />
          </button>
        </div>
      </header>
    </div>
  );
}
