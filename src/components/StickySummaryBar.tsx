"use client";

import React from "react";
import { AlertTriangle, FileOutput } from "lucide-react";
import type { CostingSummary, Currency } from "@/types";
import type { WizardStep } from "./GlacierHeader";
import { formatMoney } from "@/lib/format";

interface StickySummaryBarProps {
  summary: CostingSummary;
  quoteCurrency: Currency;
  productUnit: string;
  activeStep: WizardStep;
  onGoToExport: () => void;
}

export function StickySummaryBar({
  summary,
  quoteCurrency,
  productUnit,
  activeStep,
  onGoToExport,
}: StickySummaryBarProps) {
  const isLoss = summary.netProfitUnit < 0;
  const lossPerUnit = Math.abs(summary.netProfitUnit);
  const unitLower = (productUnit.trim() || "Mét").toLowerCase();

  return (
    <div
      role="region"
      aria-label="Thanh tổng kết giá vốn và lợi nhuận"
      className={`fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-md transition-colors duration-200 print:hidden ${
        isLoss
          ? "border-rose-300 bg-[#FEF2F2]/95"
          : "border-[#DDD8CE] bg-[#FFFFFF]/95"
      }`}
    >
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5">
          <div>
            <span className="block text-[11px] text-[#5C5852]">
              Giá vốn / 1 {unitLower}
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#171614]">
              {formatMoney(summary.unitCost, quoteCurrency)}
            </span>
          </div>

          <div className="h-7 w-px bg-[#DDD8CE]" aria-hidden="true" />

          <div>
            <span className="block text-[11px] text-[#5C5852]">
              Giá bán {summary.pricingTerm} / 1 {unitLower}
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#14534B]">
              {formatMoney(summary.netUnitSellPrice, quoteCurrency)}
              <span className="ml-1 font-sans text-[11px] font-normal text-[#5C5852]">
                /{unitLower}
              </span>
            </span>
          </div>

          <div className="h-7 w-px bg-[#DDD8CE]" aria-hidden="true" />

          {isLoss ? (
            <div
              role="alert"
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-100/80 px-2.5 py-1 text-xs font-semibold text-[#B91C1C]"
            >
              <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono tabular-nums">
                Đang lỗ {formatMoney(lossPerUnit, quoteCurrency)}/{unitLower}
              </span>
              <span className="hidden font-mono text-[11px] sm:inline">
                ({summary.actualMarginPercent.toFixed(1)}%)
              </span>
            </div>
          ) : (
            <div>
              <span className="block text-[11px] text-[#5C5852]">
                Biên lợi nhuận
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-[#15803D]">
                {summary.actualMarginPercent.toFixed(1)}%
                <span className="ml-1.5 hidden text-xs font-normal text-[#5C5852] sm:inline">
                  (+{formatMoney(summary.netProfitUnit, quoteCurrency)}/{unitLower})
                </span>
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onGoToExport}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 ${
            isLoss
              ? "bg-[#B91C1C] hover:bg-red-800 focus-visible:outline-[#B91C1C]"
              : "bg-[#14534B] hover:bg-[#0F3F39] focus-visible:outline-[#14534B]"
          }`}
        >
          <FileOutput aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{activeStep === 3 ? "Tới nút Xuất file" : "Xuất Báo giá"}</span>
        </button>
      </div>
    </div>
  );
}
