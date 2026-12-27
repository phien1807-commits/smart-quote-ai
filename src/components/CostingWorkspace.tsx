"use client";

import React, { useRef } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  Boxes,
  Factory,
  PackageCheck,
  Plus,
  SlidersHorizontal,
  Trash2,
  Truck,
  Warehouse,
} from "lucide-react";
import type {
  CostCategory,
  CostItem,
  CostingSummary,
  Currency,
  ExchangeRates,
  MasterCostRecord,
  ProfitFormula,
  ShippingMode,
  SimulationParams,
  WarehousingMode,
} from "@/types";
import { calculateItemLineCost } from "@/lib/costingEngine";
import { createId, formatMoney, formatMoneyPlain } from "@/lib/format";

interface CostingWorkspaceProps {
  items: CostItem[];
  simulation: SimulationParams;
  summary: CostingSummary;
  quoteCurrency: Currency;
  rates: ExchangeRates;
  masterCosts: MasterCostRecord[];
  productUnit: string;
  onChangeProductUnit: (unit: string) => void;
  onChangeItems: (items: CostItem[]) => void;
  onChangeSimulation: (sim: SimulationParams) => void;
  onSaveToMaster: (item: CostItem) => void;
}

interface CategoryMeta {
  key: CostCategory;
  title: string;
  subtitle: string;
  barColor: string;
  badgeBg: string;
  icon: React.ReactNode;
}

const CATEGORIES: CategoryMeta[] = [
  {
    key: "raw_material",
    title: "Giá sợi (Nguyên liệu)",
    subtitle: "Sợi dọc, sợi ngang • Định mức × Đơn giá × (1 + % Hao hụt)",
    barColor: "bg-[#171614]",
    badgeBg: "bg-[#EFECE4] text-[#171614] border-[#DDD8CE]",
    icon: <Boxes aria-hidden="true" className="h-4 w-4 text-[#171614]" />,
  },
  {
    key: "processing",
    title: "Dệt, Nhuộm & Hóa chất / Phụ liệu",
    subtitle: "Giá dệt, giá nhuộm, hóa chất nhuộm, phụ liệu giữ màu / cầm màu, hậu chỉnh lý",
    barColor: "bg-[#14534B]",
    badgeBg: "bg-[#14534B]/10 text-[#14534B] border-[#14534B]/20",
    icon: <Factory aria-hidden="true" className="h-4 w-4 text-[#14534B]" />,
  },
  {
    key: "shipping",
    title: "Vận chuyển & Logistics (FOB)",
    subtitle: "Tính vào giá FOB (tự động loại trừ khi chọn báo giá EXW tại xưởng)",
    barColor: "bg-[#9A6B38]",
    badgeBg: "bg-[#9A6B38]/10 text-[#7C5328] border-[#9A6B38]/25",
    icon: <Truck aria-hidden="true" className="h-4 w-4 text-[#9A6B38]" />,
  },
  {
    key: "warehousing",
    title: "Khấu hao máy móc & Lưu kho",
    subtitle: "Chi phí khấu hao máy dệt/nhuộm, lưu kho, đóng gói hoặc % chi phí cố định",
    barColor: "bg-[#8C857B]",
    badgeBg: "bg-[#EFECE4] text-[#5C5852] border-[#DDD8CE]",
    icon: <Warehouse aria-hidden="true" className="h-4 w-4 text-[#5C5852]" />,
  },
];

export function CostingWorkspace({
  items,
  simulation,
  summary,
  quoteCurrency,
  rates,
  masterCosts,
  productUnit,
  onChangeProductUnit,
  onChangeItems,
  onChangeSimulation,
  onSaveToMaster,
}: CostingWorkspaceProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const unitLabel = productUnit.trim() || "Mét";
  const unitLower = unitLabel.toLowerCase();

  // Excel-like Enter key navigation across inputs in the costing tables
  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter") return;
    const target = e.target as HTMLElement;
    if (
      target.tagName !== "INPUT" &&
      target.tagName !== "SELECT"
    ) {
      return;
    }
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const focusables = Array.from(
      container.querySelectorAll<HTMLElement>(
        "input:not([disabled]):not([type='hidden']):not([type='range']), select:not([disabled])"
      )
    );
    const idx = focusables.indexOf(target);
    if (idx >= 0) {
      const nextIdx = e.shiftKey ? idx - 1 : idx + 1;
      const next = focusables[nextIdx];
      if (next) {
        next.focus();
        if (next instanceof HTMLInputElement) {
          next.select();
        }
      }
    }
  };

  const addRow = (category: CostCategory) => {
    const newItem: CostItem = {
      id: createId("cost"),
      name: "",
      category,
      unit:
        category === "shipping"
          ? "chuyến"
          : category === "warehousing"
          ? "ngày"
          : "cái",
      quantity: 1,
      unit_price: 0,
      currency: quoteCurrency,
      wastage_percent: category === "raw_material" ? 2 : 0,
      shipping_mode: category === "shipping" ? "per_batch" : undefined,
      warehousing_mode: category === "warehousing" ? "duration" : undefined,
    };
    onChangeItems([...items, newItem]);
  };

  const addFromMaster = (record: MasterCostRecord) => {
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
    onChangeItems([...items, newItem]);
  };

  const updateItem = <K extends keyof CostItem>(
    id: string,
    field: K,
    value: CostItem[K]
  ) => {
    onChangeItems(
      items.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const removeItem = (id: string) => {
    onChangeItems(items.filter((i) => i.id !== id));
  };

  const baseBatchSubtotal =
    summary.breakdown.raw_material.batchAmount +
    summary.breakdown.processing.batchAmount +
    summary.breakdown.shipping.batchAmount;

  return (
    <section
      aria-labelledby="costing-engine-heading"
      className="space-y-6"
    >
      {/* Top Ledger Figures Strip + Cost Share Bar */}
      <div className="overflow-hidden rounded-xl border border-[#DDD8CE] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD8CE] px-5 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1
              id="costing-engine-heading"
              className="ts-title text-lg text-[#171614]"
            >
              Bảng chiết tính giá thành
            </h1>
            <div
              role="group"
              aria-label="Đơn vị tính giá"
              className="inline-flex items-center gap-1 rounded-lg border border-[#DDD8CE] bg-[#F6F4EF] p-0.5 text-xs"
            >
              <span className="px-2 text-[11px] text-[#5C5852]">Tính theo:</span>
              {["Mét", "Cuộn", "Yard", "Kg"].map((u) => (
                <button
                  key={u}
                  type="button"
                  aria-pressed={unitLower === u.toLowerCase()}
                  onClick={() => onChangeProductUnit(u)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    unitLower === u.toLowerCase()
                      ? "bg-[#14534B] text-white"
                      : "text-[#5C5852] hover:text-[#171614]"
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
          <span className="text-xs text-[#5C5852]">
            Nhấn{" "}
            <kbd className="rounded border border-[#DDD8CE] bg-[#F6F4EF] px-1.5 py-0.5 font-mono text-[11px] text-[#171614]">
              Tab
            </kbd>{" "}
            hoặc{" "}
            <kbd className="rounded border border-[#DDD8CE] bg-[#F6F4EF] px-1.5 py-0.5 font-mono text-[11px] text-[#171614]">
              Enter
            </kbd>{" "}
            để di chuyển ô
          </span>
        </div>

        {/* Hairline-Divided Architectural Ledger Figures */}
        <div className="grid grid-cols-1 divide-y divide-[#DDD8CE] sm:grid-cols-2 sm:divide-y-0 sm:divide-x xl:grid-cols-5">
          <div className="px-5 py-4">
            <p className="text-xs text-[#5C5852]">Tổng giá vốn cả lô</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#171614]">
              {formatMoney(summary.totalBatchCost, quoteCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5C5852]">
              MOQ {summary.moq.toLocaleString("vi-VN")} {unitLower}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-xs text-[#5C5852]">Giá vốn / 1 {unitLower}</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#171614]">
              {formatMoney(summary.unitCost, quoteCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5C5852]">
              {simulation.pricingTerm} · {quoteCurrency}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-xs text-[#5C5852]">
              Giá bán {simulation.pricingTerm} / 1 {unitLower}
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#14534B]">
              {formatMoney(summary.netUnitSellPrice, quoteCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5C5852]">
              Chưa VAT • Lô {formatMoney(summary.subtotalBeforeVat, quoteCurrency)}
            </p>
          </div>

          <div className="bg-[#F6F4EF]/70 px-5 py-4">
            <p className="text-xs text-[#5C5852]">
              Tổng thanh toán (VAT {simulation.vatPercent}%)
            </p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#171614]">
              {formatMoney(summary.grandTotal, quoteCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#5C5852]">
              Thuế VAT {formatMoney(summary.vatAmount, quoteCurrency)}
            </p>
          </div>

          <div
            className={`px-5 py-4 transition-colors duration-200 ${
              summary.netProfitUnit >= 0 ? "bg-[#F0FDF4]/50" : "bg-[#FEF2F2]"
            }`}
          >
            <p
              className={`flex items-center gap-1 text-xs font-medium ${
                summary.netProfitUnit >= 0
                  ? "text-[#15803D]"
                  : "text-[#B91C1C]"
              }`}
            >
              {summary.netProfitUnit < 0 && (
                <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              )}
              {summary.netProfitUnit >= 0
                ? "Lợi nhuận ròng dự kiến"
                : `Đang lỗ ${formatMoney(Math.abs(summary.netProfitUnit), quoteCurrency)}/${unitLower}`}
            </p>
            <p
              className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                summary.netProfitUnit >= 0
                  ? "text-[#15803D]"
                  : "text-[#B91C1C]"
              }`}
            >
              {formatMoney(summary.netProfitBatch, quoteCurrency)}
            </p>
            <p
              className={`mt-0.5 text-[11px] ${
                summary.netProfitUnit >= 0
                  ? "text-[#15803D]"
                  : "text-[#B91C1C]"
              }`}
            >
              Margin {summary.actualMarginPercent.toFixed(1)}% · Markup{" "}
              {summary.actualMarkupPercent.toFixed(1)}%
            </p>
          </div>
        </div>

        {/* Restrained 4-Tone Cost Share Bar */}
        <div className="border-t border-[#DDD8CE] bg-[#F6F4EF]/50 px-5 py-3.5">
          <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#EFECE4]">
            {CATEGORIES.map((cat) => {
              const pct = summary.breakdown[cat.key].percent;
              if (pct <= 0) return null;
              return (
                <div
                  key={cat.key}
                  style={{ width: `${pct}%` }}
                  title={`${cat.title}: ${pct.toFixed(1)}%`}
                  className={`${cat.barColor} transition-all duration-300`}
                />
              );
            })}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 text-xs">
            {CATEGORIES.map((cat) => {
              const b = summary.breakdown[cat.key];
              return (
                <div key={cat.key} className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${cat.barColor}`}
                  />
                  <span className="text-[#5C5852]">{cat.title}</span>
                  <span className="font-mono font-semibold tabular-nums text-[#171614]">
                    {b.percent.toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Split: 4 Cost Tables (Left) + Real-time Simulator (Right) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* 4 Cost Groups */}
        <div
          ref={containerRef}
          onKeyDown={handleGridKeyDown}
          className="space-y-4 xl:col-span-8"
        >
          {CATEGORIES.map((cat) => {
            const catItems = items.filter((i) => i.category === cat.key);
            const catMaster = masterCosts.filter((m) => m.category === cat.key);
            const catTotal = summary.breakdown[cat.key];

            return (
              <div
                key={cat.key}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3">
                  <div className="flex items-center gap-2">
                    {cat.icon}
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {cat.title}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {cat.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums ${cat.badgeBg}`}
                    >
                      {formatMoney(catTotal.batchAmount, quoteCurrency)}
                    </span>

                    {catMaster.length > 0 && (
                      <select
                        aria-label={`Chọn nhanh từ danh mục ${cat.title}`}
                        defaultValue=""
                        onChange={(e) => {
                          const found = catMaster.find(
                            (m) => m.id === e.target.value
                          );
                          if (found) addFromMaster(found);
                          e.target.value = "";
                        }}
                        className="max-w-[165px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="">+ Chọn từ Kho giá</option>
                        {catMaster.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({formatMoneyPlain(m.unit_price, m.currency)}{" "}
                            {m.currency})
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => addRow(cat.key)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-blue-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Thêm dòng
                    </button>
                  </div>
                </div>

                <div
                  tabIndex={0}
                  role="region"
                  aria-label={cat.title}
                  className="overflow-x-auto"
                >
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                    <thead className="border-b border-slate-200 bg-white text-[11px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Hạng mục</th>
                        <th className="w-20 px-2 py-2 font-semibold">ĐVT</th>
                        <th className="w-24 px-2 py-2 text-right font-semibold">
                          {cat.key === "warehousing"
                            ? "Ngày/Tháng"
                            : "Định mức/SL"}
                        </th>
                        <th className="w-28 px-2 py-2 text-right font-semibold">
                          {cat.key === "warehousing" ? "Đơn giá / %" : "Đơn giá"}
                        </th>
                        <th className="w-20 px-2 py-2 font-semibold">Tiền tệ</th>
                        {cat.key === "raw_material" && (
                          <th className="w-20 px-2 py-2 text-right font-semibold">
                            Hao hụt %
                          </th>
                        )}
                        {cat.key === "shipping" && (
                          <th className="w-36 px-2 py-2 font-semibold">
                            Chế độ tính
                          </th>
                        )}
                        {cat.key === "warehousing" && (
                          <th className="w-36 px-2 py-2 font-semibold">
                            Chế độ tính
                          </th>
                        )}
                        <th className="w-28 px-2 py-2 text-right font-semibold">
                          1 {unitLabel} ({quoteCurrency})
                        </th>
                        <th className="w-32 px-3 py-2 text-right font-semibold">
                          Cả lô ({quoteCurrency})
                        </th>
                        <th className="w-16 px-2 py-2 text-center font-semibold">
                          Tác vụ
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {catItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={9}
                            className="px-4 py-4 text-center text-slate-400"
                          >
                            Chưa có hạng mục nào. Bấm &quot;Thêm dòng&quot; hoặc chọn từ Kho giá.
                          </td>
                        </tr>
                      ) : (
                        catItems.map((item) => {
                          const calc = calculateItemLineCost(
                            item,
                            simulation.moq,
                            quoteCurrency,
                            rates,
                            baseBatchSubtotal
                          );
                          const isFixedPct =
                            cat.key === "warehousing" &&
                            item.warehousing_mode === "fixed_percent";

                          return (
                            <tr
                              key={item.id}
                              className="transition hover:bg-blue-50/30"
                            >
                              <td className="px-2.5 py-1.5">
                                <input
                                  type="text"
                                  value={item.name}
                                  placeholder="Nhập tên chi phí..."
                                  onChange={(e) =>
                                    updateItem(item.id, "name", e.target.value)
                                  }
                                  className="w-full rounded border border-transparent px-1.5 py-1 text-slate-900 placeholder:text-slate-400 hover:border-slate-200 focus:border-blue-600 focus:bg-white focus:outline-none"
                                />
                              </td>
                              <td className="px-1.5 py-1.5">
                                <input
                                  type="text"
                                  value={isFixedPct ? "%" : item.unit}
                                  disabled={isFixedPct}
                                  onChange={(e) =>
                                    updateItem(item.id, "unit", e.target.value)
                                  }
                                  className="w-full rounded border border-transparent px-1.5 py-1 text-slate-700 hover:border-slate-200 focus:border-blue-600 focus:bg-white focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                                />
                              </td>
                              <td className="px-1.5 py-1.5">
                                <input
                                  type="number"
                                  step="any"
                                  min={0}
                                  disabled={isFixedPct}
                                  value={isFixedPct ? 1 : item.quantity}
                                  onChange={(e) =>
                                    updateItem(
                                      item.id,
                                      "quantity",
                                      Number(e.target.value)
                                    )
                                  }
                                  className="w-full rounded border border-transparent px-1.5 py-1 text-right font-mono tabular-nums text-slate-900 hover:border-slate-200 focus:border-blue-600 focus:bg-white focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                                />
                              </td>
                              <td className="px-1.5 py-1.5">
                                <input
                                  type="number"
                                  step="any"
                                  min={0}
                                  value={item.unit_price}
                                  onChange={(e) =>
                                    updateItem(
                                      item.id,
                                      "unit_price",
                                      Number(e.target.value)
                                    )
                                  }
                                  className="w-full rounded border border-transparent px-1.5 py-1 text-right font-mono tabular-nums text-slate-900 hover:border-slate-200 focus:border-blue-600 focus:bg-white focus:outline-none"
                                />
                              </td>
                              <td className="px-1.5 py-1.5">
                                <select
                                  disabled={isFixedPct}
                                  value={item.currency}
                                  onChange={(e) =>
                                    updateItem(
                                      item.id,
                                      "currency",
                                      e.target.value as Currency
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-slate-800 focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-400"
                                >
                                  <option value="VND">VND</option>
                                  <option value="USD">USD</option>
                                  <option value="CNY">CNY</option>
                                </select>
                              </td>

                              {cat.key === "raw_material" && (
                                <td className="px-1.5 py-1.5">
                                  <input
                                    type="number"
                                    step="any"
                                    min={0}
                                    value={item.wastage_percent}
                                    onChange={(e) =>
                                      updateItem(
                                        item.id,
                                        "wastage_percent",
                                        Number(e.target.value)
                                      )
                                    }
                                    className="w-full rounded border border-transparent px-1.5 py-1 text-right font-mono tabular-nums text-slate-900 hover:border-slate-200 focus:border-blue-600 focus:bg-white focus:outline-none"
                                  />
                                </td>
                              )}

                              {cat.key === "shipping" && (
                                <td className="px-1.5 py-1.5">
                                  <select
                                    value={item.shipping_mode ?? "per_batch"}
                                    onChange={(e) =>
                                      updateItem(
                                        item.id,
                                        "shipping_mode",
                                        e.target.value as ShippingMode
                                      )
                                    }
                                    className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] text-slate-800 focus:border-blue-600 focus:outline-none"
                                  >
                                    <option value="per_batch">
                                      Cả lô ÷ MOQ
                                    </option>
                                    <option value="per_unit">
                                      Theo từng SP
                                    </option>
                                  </select>
                                </td>
                              )}

                              {cat.key === "warehousing" && (
                                <td className="px-1.5 py-1.5">
                                  <select
                                    value={item.warehousing_mode ?? "duration"}
                                    onChange={(e) =>
                                      updateItem(
                                        item.id,
                                        "warehousing_mode",
                                        e.target.value as WarehousingMode
                                      )
                                    }
                                    className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] text-slate-800 focus:border-blue-600 focus:outline-none"
                                  >
                                    <option value="duration">
                                      Phí × Thời gian
                                    </option>
                                    <option value="fixed_percent">
                                      % Chi phí cố định
                                    </option>
                                  </select>
                                </td>
                              )}

                              <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-600">
                                {formatMoneyPlain(calc.unitAmount, quoteCurrency)}
                              </td>
                              <td className="px-3 py-1.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                                {formatMoneyPlain(calc.batchAmount, quoteCurrency)}
                              </td>
                              <td className="px-2 py-1.5">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    title="Lưu vào Kho giá đầu vào (Master Costing)"
                                    onClick={() => onSaveToMaster(item)}
                                    className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-700"
                                  >
                                    <BookmarkPlus className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Xóa dòng"
                                    onClick={() => removeItem(item.id)}
                                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>

        {/* Real-time Profit Simulator Panel */}
        <aside className="xl:col-span-4">
          <div
            className={`sticky top-20 rounded-2xl border bg-white p-5 shadow-sm transition-colors duration-200 ${
              summary.netProfitUnit < 0
                ? "border-rose-300 ring-2 ring-rose-200"
                : "border-[#E2E8F0]"
            }`}
          >
            <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  summary.netProfitUnit < 0
                    ? "bg-rose-100 text-rose-700"
                    : "bg-[#0369A1]/10 text-[#0369A1]"
                }`}
              >
                <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Mô phỏng Giá bán &amp; Lợi nhuận
                </h3>
                <p className="text-[11px] text-[#475569]">
                  Kéo thanh trượt để thử nhanh các kịch bản giá
                </p>
              </div>
            </div>

            {summary.netProfitUnit < 0 && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <AlertTriangle
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                />
                <div>
                  <p className="font-bold text-rose-700">
                    Đang lỗ {formatMoney(Math.abs(summary.netProfitUnit), quoteCurrency)}/{unitLower}
                  </p>
                  <p className="mt-0.5 text-[11px] text-rose-700/90">
                    Chiết khấu đang vượt quá biên lợi nhuận. Hãy giảm % chiết khấu hoặc tăng % lãi mục tiêu.
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {/* Pricing Term: EXW vs FOB */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#171614]">
                    Điều kiện giá (Incoterms)
                  </span>
                  <span className="font-mono text-[11px] text-[#5C5852]">
                    EXW {formatMoney(summary.exwUnitSellPrice, quoteCurrency)} · FOB{" "}
                    {formatMoney(summary.fobUnitSellPrice, quoteCurrency)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#EFECE4] p-1">
                  {(
                    [
                      { value: "EXW", label: "EXW", sub: "Giá tại xưởng" },
                      { value: "FOB", label: "FOB", sub: "Gồm vận chuyển" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onChangeSimulation({
                          ...simulation,
                          pricingTerm: opt.value,
                        })
                      }
                      className={`rounded-md px-2.5 py-1.5 text-left transition ${
                        simulation.pricingTerm === opt.value
                          ? "bg-white text-[#14534B] shadow-xs"
                          : "text-[#5C5852] hover:text-[#171614]"
                      }`}
                    >
                      <div className="font-mono text-xs font-semibold">
                        {opt.label}
                      </div>
                      <div className="text-[10px] opacity-80">{opt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Finishing Type: Regular vs Swatch */}
              <div>
                <span className="mb-1.5 block text-xs font-medium text-[#171614]">
                  Hậu chỉnh lý (Giặt nhuộm)
                </span>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#EFECE4] p-1">
                  {(
                    [
                      { value: "regular", label: "Regular", sub: "Đại trà (tiêu chuẩn)" },
                      { value: "swatch", label: "Swatch", sub: "Mẫu nhỏ (giá cao hơn)" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onChangeSimulation({
                          ...simulation,
                          finishingType: opt.value,
                        })
                      }
                      className={`rounded-md px-2.5 py-1.5 text-left transition ${
                        simulation.finishingType === opt.value
                          ? "bg-white text-[#14534B] shadow-xs"
                          : "text-[#5C5852] hover:text-[#171614]"
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[10px] opacity-80">{opt.sub}</div>
                    </button>
                  ))}
                </div>
                {simulation.finishingType === "swatch" && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#14534B]/25 bg-[#14534B]/5 px-3 py-2 text-xs">
                    <label
                      htmlFor="sim-swatch-surcharge"
                      className="font-medium text-[#14534B]"
                    >
                      Phụ phí Swatch trên Dệt/Nhuộm (%)
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        id="sim-swatch-surcharge"
                        type="number"
                        min={0}
                        max={200}
                        step={1}
                        value={simulation.swatchSurchargePercent}
                        onChange={(e) =>
                          onChangeSimulation({
                            ...simulation,
                            swatchSurchargePercent: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        className="w-16 rounded border border-[#14534B]/30 bg-white px-2 py-0.5 text-right font-mono text-xs font-semibold text-[#171614] focus:border-[#14534B] focus:outline-none"
                      />
                      <span className="font-mono text-xs text-[#5C5852]">%</span>
                    </div>
                  </div>
                )}
              </div>

              {/* MOQ */}
              <div>
                <label
                  htmlFor="sim-moq"
                  className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700"
                >
                  <span>Số lượng đặt hàng (MOQ)</span>
                  <span className="text-[11px] text-slate-400">
                    Tự chia lại định phí
                  </span>
                </label>
                <input
                  id="sim-moq"
                  type="number"
                  min={1}
                  step={1}
                  value={simulation.moq}
                  onChange={(e) =>
                    onChangeSimulation({
                      ...simulation,
                      moq: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-[#0369A1] focus:ring-2 focus:ring-[#0369A1]/20 focus:outline-none"
                />
                <div className="mt-1.5 flex gap-1.5">
                  {[100, 500, 1000, 5000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        onChangeSimulation({ ...simulation, moq: preset })
                      }
                      className={`flex-1 rounded-lg border py-1 font-mono text-[11px] transition ${
                        simulation.moq === preset
                          ? "border-[#0369A1] bg-[#0369A1]/10 font-semibold text-[#0369A1]"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {preset.toLocaleString("vi-VN")}
                    </button>
                  ))}
                </div>
              </div>

              {/* Formula toggle: Markup vs Margin */}
              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-700">
                  Công thức tính lãi
                </span>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                  {(
                    [
                      {
                        value: "markup",
                        label: "Markup",
                        sub: "Vốn × (1 + %)",
                      },
                      {
                        value: "margin",
                        label: "Margin",
                        sub: "Vốn / (1 - %)",
                      },
                    ] as { value: ProfitFormula; label: string; sub: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onChangeSimulation({
                          ...simulation,
                          formula: opt.value,
                        })
                      }
                      className={`rounded-lg px-2.5 py-2 text-left transition ${
                        simulation.formula === opt.value
                          ? "bg-white text-[#0369A1] shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[10px] text-slate-500">{opt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Target profit slider + number input (0% - 80%) */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <label
                    htmlFor="sim-profit-slider"
                    className="font-medium text-slate-700"
                  >
                    % Lợi nhuận mục tiêu
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      aria-label="Nhập % lợi nhuận mục tiêu"
                      type="number"
                      min={0}
                      max={80}
                      step={0.5}
                      value={simulation.targetProfitPercent}
                      onChange={(e) =>
                        onChangeSimulation({
                          ...simulation,
                          targetProfitPercent: Math.max(
                            0,
                            Math.min(80, Number(e.target.value) || 0)
                          ),
                        })
                      }
                      className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-mono text-xs font-bold tabular-nums text-[#0369A1] focus:border-[#0369A1] focus:bg-white focus:outline-none"
                    />
                    <span className="font-mono text-xs font-semibold text-slate-500">%</span>
                  </div>
                </div>
                <input
                  id="sim-profit-slider"
                  type="range"
                  min={0}
                  max={80}
                  step={0.5}
                  value={simulation.targetProfitPercent}
                  onChange={(e) =>
                    onChangeSimulation({
                      ...simulation,
                      targetProfitPercent: Number(e.target.value),
                    })
                  }
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-[#0369A1]"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
                  <span>0%</span>
                  <span>20%</span>
                  <span>40%</span>
                  <span>60%</span>
                  <span>80%</span>
                </div>
              </div>

              {/* Customer discount slider + number input (0% - 60%) */}
              <div
                className={`rounded-xl border p-3 transition-colors duration-200 ${
                  summary.netProfitUnit < 0
                    ? "border-rose-300 bg-rose-50/70"
                    : "border-slate-200 bg-slate-50/60"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                  <label
                    htmlFor="sim-discount-slider"
                    className={`font-medium ${
                      summary.netProfitUnit < 0
                        ? "text-rose-800"
                        : "text-slate-700"
                    }`}
                  >
                    Chiết khấu khách hàng (%)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      id="sim-discount"
                      aria-label="Nhập % chiết khấu khách hàng"
                      type="number"
                      min={0}
                      max={60}
                      step={0.5}
                      value={simulation.discountPercent}
                      onChange={(e) =>
                        onChangeSimulation({
                          ...simulation,
                          discountPercent: Math.max(
                            0,
                            Math.min(60, Number(e.target.value) || 0)
                          ),
                        })
                      }
                      className={`w-16 rounded-lg border px-2 py-0.5 text-right font-mono text-xs font-bold tabular-nums focus:outline-none ${
                        summary.netProfitUnit < 0
                          ? "border-rose-300 bg-white text-rose-700 focus:border-rose-600"
                          : "border-slate-200 bg-white text-slate-900 focus:border-[#0369A1]"
                      }`}
                    />
                    <span className="font-mono text-xs font-semibold text-slate-500">%</span>
                  </div>
                </div>
                <input
                  id="sim-discount-slider"
                  type="range"
                  min={0}
                  max={60}
                  step={0.5}
                  value={simulation.discountPercent}
                  onChange={(e) =>
                    onChangeSimulation({
                      ...simulation,
                      discountPercent: Number(e.target.value),
                    })
                  }
                  className={`h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 ${
                    summary.netProfitUnit < 0
                      ? "accent-rose-600"
                      : "accent-[#0F172A]"
                  }`}
                />
                <div className="mt-1 flex items-center justify-between font-mono text-[10px]">
                  <span className="text-slate-400">0% → 60%</span>
                  <span
                    className={
                      summary.netProfitUnit < 0
                        ? "font-semibold text-rose-700"
                        : "text-slate-600"
                    }
                  >
                    Giảm {formatMoney(summary.discountUnitAmount, quoteCurrency)}/sp
                  </span>
                </div>
              </div>

              {/* VAT selector */}
              <div>
                <span className="mb-1.5 block text-xs font-medium text-slate-700">
                  Thuế giá trị gia tăng (VAT)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([0, 8, 10] as const).map((vat) => (
                    <button
                      key={vat}
                      type="button"
                      onClick={() =>
                        onChangeSimulation({ ...simulation, vatPercent: vat })
                      }
                      className={`rounded-lg border py-2 font-mono text-xs font-semibold transition ${
                        simulation.vatPercent === vat
                          ? "border-[#0369A1] bg-[#0369A1]/10 text-[#0369A1]"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {vat}%
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick summary box */}
              <div
                className={`space-y-2 rounded-xl border p-3.5 text-xs ${
                  summary.netProfitUnit < 0
                    ? "border-rose-200 bg-rose-50/70"
                    : "border-slate-200 bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <PackageCheck
                    aria-hidden="true"
                    className={`h-4 w-4 ${
                      summary.netProfitUnit < 0
                        ? "text-rose-600"
                        : "text-[#0369A1]"
                    }`}
                  />
                  Tóm tắt hiệu quả đơn hàng
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Giá bán gốc (trước CK):</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    {formatMoney(summary.baseUnitSellPrice, quoteCurrency)}/{unitLower}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Giá bán thực tế (sau CK):</span>
                  <span className="font-mono font-semibold tabular-nums text-[#14534B]">
                    {formatMoney(summary.netUnitSellPrice, quoteCurrency)}/{unitLower}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    {summary.netProfitUnit >= 0
                      ? `Lãi ròng / 1 ${unitLower}:`
                      : "Trạng thái lợi nhuận:"}
                  </span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      summary.netProfitUnit >= 0
                        ? "text-emerald-700"
                        : "text-rose-700"
                    }`}
                  >
                    {summary.netProfitUnit >= 0
                      ? `+${formatMoney(summary.netProfitUnit, quoteCurrency)}`
                      : `Đang lỗ ${formatMoney(Math.abs(summary.netProfitUnit), quoteCurrency)}/${unitLower}`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
