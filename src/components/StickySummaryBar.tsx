"use client";

import React from "react";
import { AlertTriangle, ArrowRight, FileOutput } from "lucide-react";
import type { CostingSummary, Currency } from "@/types";
import type { WizardStep } from "./GlacierHeader";
import { formatMoney } from "@/lib/format";

interface StickySummaryBarProps {
  summary: CostingSummary;
  quoteCurrency: Currency;
  activeStep: WizardStep;
  onGoToExport: () => void;
}

export function StickySummaryBar({
  summary,
  quoteCurrency,
  activeStep,
  onGoToExport,
}: StickySummaryBarProps) {
  const isLoss = summary.netProfitUnit < 0;
  const lossPerUnit = Math.abs(summary.netProfitUnit);

  return (
    <div
      role="region"
      aria-label="Thanh tổng kết giá vốn và lợi nhuận"
      className={`fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-md transition-colors duration-200 print:hidden ${
        isLoss
          ? "border-rose-300 bg-rose-50/95 shadow-[0_-6px_24px_rgba(220,38,38,0.12)]"
          : "border-[#E2E8F0] bg-white/95 shadow-[0_-6px_24px_rgba(15,23,42,0.08)]"
      }`}
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <div>
            <span className="block text-[11px] font-medium text-[#475569]">
              Giá vốn / sp
            </span>
            <span className="font-mono text-sm font-bold tabular-nums text-[#0F172A]">
              {formatMoney(summary.unitCost, quoteCurrency)}
            </span>
          </div>

          <div className="h-7 w-px bg-slate-200" aria-hidden="true" />

          <div>
            <span className="block text-[11px] font-medium text-[#475569]">
              Giá bán đề xuất
            </span>
            <span className="font-mono text-sm font-bold tabular-nums text-[#0369A1]">
              {formatMoney(summary.netUnitSellPrice, quoteCurrency)}
              <span className="ml-1 font-sans text-[11px] font-normal text-[#475569]">
                /sp
              </span>
            </span>
          </div>

          <div className="h-7 w-px bg-slate-200" aria-hidden="true" />

          {isLoss ? (
            <div
              role="alert"
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700"
            >
              <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="font-mono tabular-nums">
                Đang lỗ {formatMoney(lossPerUnit, quoteCurrency)}/sp
              </span>
              <span className="hidden font-mono text-[11px] font-semibold sm:inline">
                ({summary.actualMarginPercent.toFixed(1)}%)
              </span>
            </div>
          ) : (
            <div>
              <span className="block text-[11px] font-medium text-[#475569]">
                Biên lợi nhuận
              </span>
              <span className="font-mono text-sm font-bold tabular-nums text-emerald-700">
                {summary.actualMarginPercent.toFixed(1)}%
                <span className="ml-1.5 hidden text-xs font-medium text-emerald-600 sm:inline">
                  (+{formatMoney(summary.netProfitUnit, quoteCurrency)}/sp)
                </span>
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onGoToExport}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 ${
            isLoss
              ? "bg-rose-600 hover:bg-rose-700 focus-visible:outline-rose-600"
              : "bg-[#0F172A] hover:bg-[#0369A1] focus-visible:outline-[#0369A1]"
          }`}
        >
          <FileOutput aria-hidden="true" className="h-4 w-4" />
          <span>{activeStep === 3 ? "Đi tới nút Xuất file" : "Xuất Báo giá"}</span>
          {activeStep !== 3 && <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}
