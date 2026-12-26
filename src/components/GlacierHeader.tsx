"use client";

import React, { useEffect, useState } from "react";
import { Aperture, ArrowUpRight, Globe, Settings, Sparkles } from "lucide-react";
import type { AppSettings, QuoteLanguage } from "@/types";

interface GlacierHeaderProps {
  settings: AppSettings;
  onToggleLanguage: (lang: QuoteLanguage) => void;
  onOpenSettings: () => void;
}

const SECTIONS = [
  { id: "ai-extractor", label: "Bóc tách AI" },
  { id: "costing-engine", label: "Tính giá" },
  { id: "quote-export", label: "Xuất BG" },
] as const;

export function GlacierHeader({
  settings,
  onToggleLanguage,
  onOpenSettings,
}: GlacierHeaderProps) {
  const [small, setSmall] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setSmall(y > 30);

      // Track which of the 3 core sections is currently in view
      const probe = y + window.innerHeight * 0.35;
      let current = 0;
      SECTIONS.forEach((sec, idx) => {
        const el = document.getElementById(sec.id);
        if (el && el.offsetTop <= probe) {
          current = idx;
        }
      });
      setActiveIndex(current);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleCycleNext = () => {
    if (activeIndex >= SECTIONS.length - 1) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const nextSec = SECTIONS[activeIndex + 1];
    const el = document.getElementById(nextSec.id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const nextLabel =
    activeIndex >= SECTIONS.length - 1 ? "Top" : "Next";

  return (
    <div className="fg-glacier-wrap print:hidden">
      <header
        data-small={small}
        aria-label="Thanh điều hướng SmartQuote AI"
        className="fg-glacier-bar"
      >
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="fg-glacier-brand"
          aria-label="SmartQuote AI - Về đầu trang"
        >
          <Aperture size={19} className="shrink-0 text-white" />
          <span className="truncate font-semibold tracking-tight text-white">
            SmartQuote AI
          </span>
          {!small && (
            <span className="hidden rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-200 sm:inline-block">
              {settings.quoteCurrency}
            </span>
          )}
        </a>

        {/* Quick section pills on larger screens when expanded */}
        {!small && (
          <nav
            aria-label="Điều hướng nhanh"
            className="hidden items-center gap-1 lg:flex"
          >
            {SECTIONS.map((sec, idx) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  document
                    .getElementById(sec.id)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  activeIndex === idx
                    ? "bg-white/20 text-white"
                    : "text-white/75 hover:bg-white/10 hover:text-white"
                }`}
              >
                {sec.label}
              </a>
            ))}
          </nav>
        )}

        <div className="ml-auto flex items-center gap-1.5">
          {/* Compact Language toggle */}
          <button
            type="button"
            onClick={() =>
              onToggleLanguage(settings.language === "vi" ? "vi-zh" : "vi")
            }
            title="Chuyển ngôn ngữ xuất báo giá (Tiếng Việt / Song ngữ Việt – Trung)"
            aria-label={`Ngôn ngữ báo giá: ${
              settings.language === "vi"
                ? "Tiếng Việt"
                : "Song ngữ Việt – Trung"
            }. Bấm để đổi.`}
            className="fg-glacier-icon-btn"
          >
            <Globe size={14} />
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
            <Settings size={14} />
            {settings.apiKey ? (
              <Sparkles size={12} className="hidden text-emerald-300 sm:inline" />
            ) : (
              <span className="hidden text-[10px] font-semibold text-amber-200 md:inline">
                Key
              </span>
            )}
          </button>

          {/* Primary Signature Glacier Cycle Button */}
          <button
            type="button"
            onClick={handleCycleNext}
            className="fg-glacier-cta"
            aria-label={
              activeIndex >= SECTIONS.length - 1
                ? "Cuộn về đầu trang"
                : `Chuyển tới mục ${SECTIONS[activeIndex + 1].label}`
            }
          >
            <span>{nextLabel}</span>
            <ArrowUpRight size={14} />
          </button>
        </div>
      </header>
    </div>
  );
}
