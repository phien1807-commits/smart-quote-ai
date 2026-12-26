"use client";

import React, { useRef, useState } from "react";
import {
  Copy,
  Database,
  Download,
  FolderOpen,
  History,
  Plus,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  CostCategory,
  CostItem,
  Currency,
  MasterCostRecord,
  SavedQuoteRecord,
} from "@/types";
import { createId, downloadBlob, formatMoney } from "@/lib/format";

interface LocalDataPanelProps {
  masterCosts: MasterCostRecord[];
  history: SavedQuoteRecord[];
  onChangeMasterCosts: (next: MasterCostRecord[]) => void;
  onAddMasterToCosting: (record: MasterCostRecord) => void;
  onSaveCurrentToHistory: () => void;
  onLoadQuote: (record: SavedQuoteRecord) => void;
  onCloneQuote: (record: SavedQuoteRecord) => void;
  onDeleteHistory: (id: string) => void;
  onImportBackup: (data: {
    masterCosts?: MasterCostRecord[];
    history?: SavedQuoteRecord[];
  }) => void;
}

const CATEGORY_SHORT: Record<CostCategory, string> = {
  raw_material: "NVL thô",
  processing: "Gia công",
  shipping: "Vận chuyển",
  warehousing: "Lưu kho",
};

export function LocalDataPanel({
  masterCosts,
  history,
  onChangeMasterCosts,
  onAddMasterToCosting,
  onSaveCurrentToHistory,
  onLoadQuote,
  onCloneQuote,
  onDeleteHistory,
  onImportBackup,
}: LocalDataPanelProps) {
  const [activeTab, setActiveTab] = useState<"history" | "master">("history");
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<CostCategory>("raw_material");
  const [newUnit, setNewUnit] = useState("kg");
  const [newPrice, setNewPrice] = useState<number>(0);
  const [newCurrency, setNewCurrency] = useState<Currency>("VND");
  const [newWastage, setNewWastage] = useState<number>(0);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddMaster = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const record: MasterCostRecord = {
      id: createId("mc"),
      name: newName.trim(),
      category: newCategory,
      unit: newUnit.trim() || "cái",
      unit_price: Math.max(0, Number(newPrice) || 0),
      currency: newCurrency,
      wastage_percent:
        newCategory === "raw_material" ? Math.max(0, Number(newWastage) || 0) : 0,
      shipping_mode: newCategory === "shipping" ? "per_batch" : undefined,
      warehousing_mode: newCategory === "warehousing" ? "duration" : undefined,
      updatedAt: new Date().toISOString(),
    };
    onChangeMasterCosts([record, ...masterCosts]);
    setNewName("");
    setNewPrice(0);
    setNewWastage(0);
  };

  const handleExportJson = () => {
    const payload = {
      app: "SmartQuote AI",
      exportedAt: new Date().toISOString(),
      masterCosts,
      history,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    downloadBlob(
      blob,
      `smartquote-backup-${new Date().toISOString().slice(0, 10)}.json`
    );
    setBackupMsg("Đã xuất tệp sao lưu .json thành công.");
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        masterCosts?: MasterCostRecord[];
        history?: SavedQuoteRecord[];
      };
      onImportBackup(parsed);
      setBackupMsg("Đã khôi phục dữ liệu từ tệp sao lưu .json.");
    } catch {
      setBackupMsg("Tệp .json không hợp lệ hoặc bị lỗi cấu trúc.");
    } finally {
      e.target.value = "";
    }
  };

  return (
    <section
      aria-labelledby="local-data-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold text-white">
            3
          </span>
          <div>
            <h2
              id="local-data-heading"
              className="text-base font-semibold text-slate-900"
            >
              Kho dữ liệu giá & Lịch sử cục bộ
            </h2>
            <p className="text-xs text-slate-500">
              Lưu tự động trên trình duyệt, nhân bản báo giá nhanh và sao lưu/khôi phục JSON.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSaveCurrentToHistory}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-800"
          >
            <Save className="h-3.5 w-3.5" />
            Lưu bảng tính hiện tại
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất sao lưu .json
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Nhập .json
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />
        </div>
      </div>

      {backupMsg && (
        <p className="mb-3 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
          {backupMsg}
        </p>
      )}

      {/* Tabs */}
      <div className="mb-4 flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition ${
            activeTab === "history"
              ? "border-blue-700 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <History className="h-4 w-4" />
          Lịch sử Báo giá ({history.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("master")}
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition ${
            activeTab === "master"
              ? "border-blue-700 text-blue-700"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Database className="h-4 w-4" />
          Danh mục giá đầu vào - Master Costing ({masterCosts.length})
        </button>
      </div>

      {activeTab === "history" ? (
        history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            Chưa có lịch sử báo giá nào được lưu. Bấm{" "}
            <strong>&quot;Lưu bảng tính hiện tại&quot;</strong> để lưu nhanh phiên làm việc.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {history.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 transition hover:border-blue-300 hover:bg-white"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="line-clamp-1 text-sm font-semibold text-slate-900">
                      {rec.title}
                    </h3>
                    <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700">
                      {rec.customer.quoteNo || "Draft"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    KH: {rec.customer.companyName || "Chưa nhập"} • MOQ:{" "}
                    {rec.simulation.moq.toLocaleString("vi-VN")}
                  </p>
                  <p className="mt-1 font-mono text-xs font-bold text-blue-700">
                    Tổng: {formatMoney(rec.grandTotal, rec.quoteCurrency)} (
                    {formatMoney(rec.unitSellPrice, rec.quoteCurrency)}/sp)
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Lưu lúc: {new Date(rec.savedAt).toLocaleString("vi-VN")}
                  </p>
                </div>

                <div className="mt-3 flex items-center gap-1.5 border-t border-slate-200/80 pt-2.5">
                  <button
                    type="button"
                    onClick={() => onLoadQuote(rec)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    Mở lại
                  </button>
                  <button
                    type="button"
                    onClick={() => onCloneQuote(rec)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-blue-50 px-2 py-1.5 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Nhân bản báo giá
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteHistory(rec.id)}
                    aria-label="Xóa báo giá khỏi lịch sử"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {/* Quick add to Master Costing */}
          <form
            onSubmit={handleAddMaster}
            className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12"
          >
            <input
              type="text"
              placeholder="Tên nguyên liệu / cước vận chuyển..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-4 focus:border-blue-600 focus:outline-none"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as CostCategory)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2 focus:border-blue-600 focus:outline-none"
            >
              <option value="raw_material">NVL thô</option>
              <option value="processing">Gia công</option>
              <option value="shipping">Vận chuyển</option>
              <option value="warehousing">Lưu kho</option>
            </select>
            <input
              type="text"
              placeholder="ĐVT"
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-1 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="number"
              step="any"
              min={0}
              placeholder="Đơn giá"
              value={newPrice || ""}
              onChange={(e) => setNewPrice(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-right font-mono text-xs sm:col-span-2 focus:border-blue-600 focus:outline-none"
            />
            <select
              value={newCurrency}
              onChange={(e) => setNewCurrency(e.target.value as Currency)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-1 focus:border-blue-600 focus:outline-none"
            >
              <option value="VND">VND</option>
              <option value="USD">USD</option>
              <option value="CNY">CNY</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700 sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              Lưu kho
            </button>
          </form>

          <div
            tabIndex={0}
            role="region"
            aria-label="Danh mục giá đầu vào Master Costing"
            className="overflow-x-auto rounded-xl border border-slate-200"
          >
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold">Hạng mục</th>
                  <th className="px-3 py-2 font-semibold">Nhóm</th>
                  <th className="px-3 py-2 font-semibold">ĐVT</th>
                  <th className="px-3 py-2 text-right font-semibold">Đơn giá</th>
                  <th className="px-3 py-2 text-right font-semibold">Hao hụt</th>
                  <th className="w-36 px-3 py-2 text-center font-semibold">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {masterCosts.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {rec.name}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {CATEGORY_SHORT[rec.category]}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{rec.unit}</td>
                    <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatMoney(rec.unit_price, rec.currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">
                      {rec.wastage_percent}%
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onAddMasterToCosting(rec)}
                          className="rounded-md bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          + Đưa vào tính
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeMasterCosts(
                              masterCosts.filter((m) => m.id !== rec.id)
                            )
                          }
                          aria-label={`Xóa ${rec.name}`}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
