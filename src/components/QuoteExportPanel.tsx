"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Columns3,
  FileSpreadsheet,
  FileText,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type {
  CostItem,
  CostingSummary,
  DocxColumnField,
  DocxColumnMapping,
  ExchangeRates,
  QuoteCustomerInfo,
  QuoteLanguage,
  SanitizedQuotePayload,
  SimulationParams,
  StoredDocxTemplate,
} from "@/types";
import { analyzeDocxTemplate, generateQuoteDocx } from "@/lib/docxQuoteEngine";
import { generateInternalAndQuoteExcel } from "@/lib/excelExportEngine";
import {
  deleteDocxTemplateFromIDB,
  saveDocxTemplateToIDB,
} from "@/lib/storage";
import {
  addDaysToDateISO,
  downloadBlob,
  formatDateVN,
  formatFileSize,
  formatMoneyPlain,
  formatNumber,
} from "@/lib/format";

interface QuoteExportPanelProps {
  customer: QuoteCustomerInfo;
  onChangeCustomer: (next: QuoteCustomerInfo) => void;
  language: QuoteLanguage;
  items: CostItem[];
  simulation: SimulationParams;
  summary: CostingSummary;
  rates: ExchangeRates;
  sanitizedQuote: SanitizedQuotePayload;
  storedTemplate: StoredDocxTemplate | null;
  onChangeStoredTemplate: (tpl: StoredDocxTemplate | null) => void;
  currencyHighlighted?: boolean;
}

const COLUMN_FIELD_LABELS: { value: DocxColumnField; label: string }[] = [
  { value: "index", label: "STT (1, 2, 3...)" },
  { value: "name", label: "Tên sản phẩm / Dịch vụ" },
  { value: "spec", label: "Quy cách / Thông số" },
  { value: "unit", label: "Đơn vị tính (ĐVT)" },
  { value: "quantity", label: "Số lượng (MOQ)" },
  { value: "unitPrice", label: "Đơn giá bán" },
  { value: "totalPrice", label: "Thành tiền" },
  { value: "note", label: "Ghi chú" },
  { value: "ignore", label: "— Bỏ qua (Giữ nguyên) —" },
];

export function QuoteExportPanel({
  customer,
  onChangeCustomer,
  language,
  items,
  simulation,
  summary,
  rates,
  sanitizedQuote,
  storedTemplate,
  onChangeStoredTemplate,
  currencyHighlighted = false,
}: QuoteExportPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mappingDialogRef = useRef<HTMLDialogElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [exportingWord, setExportingWord] = useState(false);
  const [columnOverrides, setColumnOverrides] = useState<DocxColumnMapping[]>(
    []
  );
  const [mappingOpen, setMappingOpen] = useState(false);

  useEffect(() => {
    if (storedTemplate) {
      setColumnOverrides(storedTemplate.analysis.columns);
    } else {
      setColumnOverrides([]);
    }
  }, [storedTemplate]);

  useEffect(() => {
    const dialog = mappingDialogRef.current;
    if (!dialog) return;
    if (mappingOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [mappingOpen]);

  useEffect(() => {
    const dialog = mappingDialogRef.current;
    if (!dialog) return;
    const onClose = () => setMappingOpen(false);
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  const handleTemplateUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".docx")) {
      setTemplateError("Vui lòng chọn tệp Microsoft Word định dạng .docx.");
      return;
    }
    setTemplateError(null);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const analysis = await analyzeDocxTemplate(arrayBuffer);
      const saved = await saveDocxTemplateToIDB({
        fileName: file.name,
        fileSize: file.size,
        uploadedAt: new Date().toISOString(),
        arrayBuffer,
        analysis,
      });
      onChangeStoredTemplate(saved);
    } catch (err) {
      setTemplateError(
        err instanceof Error
          ? err.message
          : "Không thể đọc cấu trúc tệp .docx này."
      );
    }
  };

  const handleRemoveTemplate = async () => {
    await deleteDocxTemplateFromIDB();
    onChangeStoredTemplate(null);
    setTemplateError(null);
  };

  const handleColumnFieldChange = async (
    colIndex: number,
    mappedField: DocxColumnField
  ) => {
    const nextCols = columnOverrides.map((c) =>
      c.colIndex === colIndex ? { ...c, mappedField } : c
    );
    setColumnOverrides(nextCols);
    if (storedTemplate) {
      const updated = await saveDocxTemplateToIDB({
        fileName: storedTemplate.fileName,
        fileSize: storedTemplate.fileSize,
        uploadedAt: storedTemplate.uploadedAt,
        arrayBuffer: storedTemplate.arrayBuffer,
        analysis: {
          ...storedTemplate.analysis,
          columns: nextCols,
        },
      });
      onChangeStoredTemplate(updated);
    }
  };

  const handleExportWord = async () => {
    setExportingWord(true);
    try {
      const blob = await generateQuoteDocx({
        payload: sanitizedQuote,
        template: storedTemplate
          ? {
              arrayBuffer: storedTemplate.arrayBuffer,
              analysis: storedTemplate.analysis,
              columnOverrides,
            }
          : null,
      });
      const safeNo = (customer.quoteNo || "BaoGia").replace(/[^\w-]/g, "_");
      downloadBlob(blob, `${safeNo}_${sanitizedQuote.currency}.docx`);
    } catch (err) {
      setTemplateError(
        err instanceof Error ? err.message : "Lỗi xuất file Word (.docx)."
      );
    } finally {
      setExportingWord(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      const blob = await generateInternalAndQuoteExcel({
        items,
        simulation,
        summary,
        rates,
        customer,
        sanitizedQuote,
      });
      const safeNo = (customer.quoteNo || "BaoGiaVai").replace(/[^\w-]/g, "_");
      downloadBlob(blob, `${safeNo}_BaoGia_ChietTinh.xlsx`);
    } catch (err) {
      setTemplateError(
        err instanceof Error ? err.message : "Lỗi xuất file Excel (.xlsx)."
      );
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const isBilingual = language === "vi-zh";

  return (
    <section
      aria-labelledby="quote-export-heading"
      className="space-y-5"
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:hidden">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold text-white">
              4
            </span>
            <div>
              <h2
                id="quote-export-heading"
                className="text-base font-semibold text-slate-900"
              >
                Mẫu Word (.docx) Công ty, Xem trước & Xuất Báo giá
              </h2>
              <p className="text-xs text-slate-500">
                Tự động đổ dữ liệu bán hàng vào file mẫu Word riêng của công ty — bảo toàn 100% khung viền, màu sắc & phông Việt–Trung.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Cách ly 100% giá vốn nội bộ
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Customer & Product Quotation Info */}
          <div className="space-y-4 lg:col-span-7">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Thông tin Báo giá gửi Khách hàng
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#171614]">
                  Mã sản phẩm
                </label>
                <input
                  type="text"
                  value={customer.productCode}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, productCode: e.target.value })
                  }
                  placeholder="VD: SAT-2026-01"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 font-mono text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#171614]">
                  Mã công ty
                </label>
                <input
                  type="text"
                  value={customer.companyCode}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, companyCode: e.target.value })
                  }
                  placeholder="VD: CMP-VN08"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 font-mono text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                  <label className="text-xs font-medium text-[#171614]">
                    Tên sản phẩm (Loại vải)
                  </label>
                  <div className="flex items-center gap-1">
                    {["Vải Satin", "Vải Linen", "Vải Plain"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          onChangeCustomer({ ...customer, productName: preset })
                        }
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                          customer.productName === preset
                            ? "border-[#14534B] bg-[#14534B]/10 text-[#14534B]"
                            : "border-[#DDD8CE] bg-[#F6F4EF] text-[#5C5852] hover:text-[#171614]"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={customer.productName}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, productName: e.target.value })
                  }
                  placeholder="VD: Vải Satin / Vải Linen / Vải Plain..."
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              {isBilingual && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#171614]">
                    Tên sản phẩm tiếng Trung (品名 - Song ngữ Việt – Trung)
                  </label>
                  <input
                    type="text"
                    value={customer.productNameZh}
                    onChange={(e) =>
                      onChangeCustomer({
                        ...customer,
                        productNameZh: e.target.value,
                      })
                    }
                    placeholder="VD: 弹力色丁面料 / 亚麻面料 / 平纹面料"
                    className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-[#171614]">
                  Quy cách sợi (gồm các loại sợi nào)
                </label>
                <input
                  type="text"
                  value={customer.yarnSpec}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, yarnSpec: e.target.value })
                  }
                  placeholder="VD: 75D×100D (Sợi dọc Poly + Ngang Spandex)"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#171614]">
                  Thành phần vải
                </label>
                <input
                  type="text"
                  value={customer.fabricComposition}
                  onChange={(e) =>
                    onChangeCustomer({
                      ...customer,
                      fabricComposition: e.target.value,
                    })
                  }
                  placeholder="VD: 97% Polyester, 3% Spandex"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#171614]">
                  Khổ vải (tách riêng)
                </label>
                <input
                  type="text"
                  value={customer.fabricWidth}
                  onChange={(e) =>
                    onChangeCustomer({
                      ...customer,
                      fabricWidth: e.target.value,
                    })
                  }
                  placeholder="VD: 150 cm"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#171614]">
                  Khối lượng / Trọng lượng (GSM)
                </label>
                <input
                  type="text"
                  value={customer.fabricWeight}
                  onChange={(e) =>
                    onChangeCustomer({
                      ...customer,
                      fabricWeight: e.target.value,
                    })
                  }
                  placeholder="VD: 185 GSM"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                  <label className="text-xs font-medium text-[#171614]">
                    Đơn vị tính giá (trên 1 mét hay 1 cuộn)
                  </label>
                  <div className="flex items-center gap-1">
                    {["Mét", "Cuộn", "Yard", "Kg"].map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() =>
                          onChangeCustomer({ ...customer, productUnit: u })
                        }
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                          customer.productUnit.toLowerCase() === u.toLowerCase()
                            ? "border-[#14534B] bg-[#14534B]/10 text-[#14534B]"
                            : "border-[#DDD8CE] bg-[#F6F4EF] text-[#5C5852] hover:text-[#171614]"
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  value={customer.productUnit}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, productUnit: e.target.value })
                  }
                  placeholder="Mét / Cuộn / Yard / Kg"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 flex items-center justify-between text-xs font-medium text-[#171614]">
                  <span>Chi tiết hậu chỉnh lý (Giặt nhuộm)</span>
                  <span className="rounded bg-[#EFECE4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#14534B]">
                    Chế độ: {simulation.finishingType === "swatch" ? "Swatch" : "Regular"} · {simulation.pricingTerm}
                  </span>
                </label>
                <input
                  type="text"
                  value={customer.finishingDetails}
                  onChange={(e) =>
                    onChangeCustomer({
                      ...customer,
                      finishingDetails: e.target.value,
                    })
                  }
                  placeholder="VD: Giặt enzyme mềm vải, cầm màu, định hình nhiệt chống co rút"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#171614]">
                  Tên công ty Khách hàng
                </label>
                <input
                  type="text"
                  value={customer.companyName}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, companyName: e.target.value })
                  }
                  placeholder="Công ty TNHH May Mặc ABC"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#171614]">
                  Người liên hệ (Attn)
                </label>
                <input
                  type="text"
                  value={customer.contactPerson}
                  onChange={(e) =>
                    onChangeCustomer({
                      ...customer,
                      contactPerson: e.target.value,
                    })
                  }
                  placeholder="Ms. Nguyễn Minh Anh"
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#171614]">
                  Số báo giá
                </label>
                <input
                  type="text"
                  value={customer.quoteNo}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, quoteNo: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#DDD8CE] px-3 py-2 font-mono text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#171614]">
                    Ngày tính giá
                  </label>
                  <input
                    type="date"
                    value={customer.quoteDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      onChangeCustomer({
                        ...customer,
                        quoteDate: nextDate,
                        validUntil: addDaysToDateISO(nextDate, 15),
                      });
                    }}
                    className="w-full rounded-lg border border-[#DDD8CE] px-2.5 py-2 text-xs text-[#171614] focus:border-[#14534B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#171614]">
                    Hiệu lực (15 ngày)
                  </label>
                  <input
                    type="date"
                    value={customer.validUntil}
                    onChange={(e) =>
                      onChangeCustomer({
                        ...customer,
                        validUntil: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-[#DDD8CE] px-2.5 py-2 text-xs text-[#171614] focus:border-[#14534B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Điều khoản thanh toán
                </label>
                <input
                  type="text"
                  value={customer.paymentTerms}
                  onChange={(e) =>
                    onChangeCustomer({
                      ...customer,
                      paymentTerms: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Điều kiện giao hàng
                </label>
                <input
                  type="text"
                  value={customer.deliveryTerms}
                  onChange={(e) =>
                    onChangeCustomer({
                      ...customer,
                      deliveryTerms: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Đơn vị phát hành (Công ty của bạn)
                </label>
                <input
                  type="text"
                  value={customer.senderCompany}
                  onChange={(e) =>
                    onChangeCustomer({
                      ...customer,
                      senderCompany: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Thông tin liên hệ bên gửi
                </label>
                <input
                  type="text"
                  value={customer.senderContact}
                  onChange={(e) =>
                    onChangeCustomer({
                      ...customer,
                      senderContact: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Right: Company .docx Template Manager + Export Actions */}
          <div className="flex flex-col justify-between space-y-4 lg:col-span-5">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Quản lý File mẫu Word (.docx) của Công ty
              </h3>

              <input
                ref={fileInputRef}
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  handleTemplateUpload(e.target.files?.[0]);
                  e.target.value = "";
                }}
                className="hidden"
              />

              {!storedTemplate ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleTemplateUpload(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition ${
                    isDragging
                      ? "border-blue-600 bg-blue-50"
                      : "border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/40"
                  }`}
                >
                  <UploadCloud className="mb-2 h-7 w-7 text-blue-600" />
                  <p className="text-sm font-medium text-slate-800">
                    Kéo & thả file Báo giá .docx của công ty
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Hỗ trợ cả mẫu có thẻ <code className="font-mono">{"{{...}}"}</code> lẫn file báo giá cũ không có thẻ. Lưu 1 lần trong IndexedDB dùng mãi mãi.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <FileText className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {storedTemplate.fileName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatFileSize(storedTemplate.fileSize)} • Tải lên:{" "}
                          {new Date(storedTemplate.uploadedAt).toLocaleString(
                            "vi-VN"
                          )}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Analysis Badges */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {storedTemplate.analysis.mode === "placeholder" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-1 text-[11px] font-semibold text-indigo-800">
                        <Sparkles className="h-3 w-3" />
                        Phát hiện thẻ {"{{...}}"} (
                        {storedTemplate.analysis.detectedPlaceholders.length}{" "}
                        thẻ)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Tự động thích ứng cấu trúc Công ty
                      </span>
                    )}

                    {columnOverrides.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700">
                        Bảng Báo giá ({columnOverrides.length} cột):{" "}
                        {columnOverrides.map((c) => c.headerText).join(" | ")}
                      </span>
                    )}
                  </div>

                  {/* Template Actions */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {columnOverrides.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMappingOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                      >
                        <Columns3 className="h-3.5 w-3.5" />
                        Xem trước ánh xạ cột
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Đổi file mẫu
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveTemplate}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa / Dùng mẫu mặc định
                    </button>
                  </div>
                </div>
              )}

              {templateError && (
                <p className="mt-2 text-xs font-medium text-rose-600">
                  {templateError}
                </p>
              )}
            </div>

            {/* 3 Export Buttons (Excel primary for textile quotation) */}
            <div
              id="export-actions-box"
              className="scroll-mt-24 space-y-2.5 rounded-xl border border-[#DDD8CE] bg-[#F6F4EF] p-4"
            >
              <p className="text-xs font-semibold text-[#171614]">
                Xuất file Báo giá &amp; Chiết tính (100% trên trình duyệt)
              </p>

              <button
                type="button"
                onClick={handleExportExcel}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#14534B] px-4 py-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#0F3F39]"
              >
                <FileSpreadsheet aria-hidden="true" className="h-4 w-4" />
                Xuất Excel Báo giá Vải &amp; Chiết tính (.xlsx)
              </button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={exportingWord}
                  onClick={handleExportWord}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#171614] bg-[#171614] px-3.5 py-2.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#2E2C28] disabled:opacity-60"
                >
                  <FileText aria-hidden="true" className="h-4 w-4" />
                  {exportingWord
                    ? "Đang tạo Word..."
                    : storedTemplate
                    ? "Xuất Word (Mẫu CTY)"
                    : "Xuất Word (.docx)"}
                </button>

                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#DDD8CE] bg-white px-3.5 py-2.5 text-xs font-medium text-[#171614] transition-colors duration-150 hover:bg-[#EFECE4]"
                >
                  <Printer aria-hidden="true" className="h-4 w-4" />
                  In PDF (Khổ A4)
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live A4 Quotation Preview (also serves as the @media print area) */}
      <div
        className={`print-sheet mx-auto max-w-[210mm] rounded-xl border bg-white p-8 transition-all duration-300 print:m-0 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none print:ring-0 ${
          currencyHighlighted
            ? "border-[#14534B] ring-4 ring-[#14534B]/15"
            : "border-[#DDD8CE]"
        }`}
      >
        {currencyHighlighted && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex items-center justify-between rounded-lg border border-[#14534B]/30 bg-[#14534B]/10 px-3 py-2 text-xs font-medium text-[#14534B] print:hidden"
          >
            <span>
              Đã đổi đơn vị báo giá sang{" "}
              <strong className="font-mono">{sanitizedQuote.currency}</strong> —
              kiểm tra lại đơn giá trước khi xuất file.
            </span>
          </div>
        )}

        <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h3 className="text-lg font-bold tracking-tight text-slate-900">
              {sanitizedQuote.senderCompany || "SMARTQUOTE TEXTILE"}
            </h3>
            <p className="text-xs text-slate-500">
              {sanitizedQuote.senderContact}
            </p>
          </div>
          <div className="text-right">
            <span className="inline-block rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-800 print:border print:border-slate-300 print:bg-transparent">
              {sanitizedQuote.quoteNo || "BG-001"} · {sanitizedQuote.pricingTerm}
            </span>
            <p className="mt-1 text-xs text-slate-500">
              {isBilingual ? "Ngày tính giá / 报价日期:" : "Ngày tính giá:"}{" "}
              {formatDateVN(sanitizedQuote.quoteDate)}
            </p>
          </div>
        </div>

        <div className="my-5 text-center">
          <h4 className="text-xl font-bold tracking-wide text-slate-900">
            {isBilingual ? "BẢNG BÁO GIÁ VẢI / 面料报价单" : "BẢNG BÁO GIÁ VẢI"}
          </h4>
        </div>

        <div className="mb-5 grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-4 text-xs sm:grid-cols-2 print:border print:border-slate-200 print:bg-white">
          <p>
            <strong className="text-slate-700">
              {isBilingual ? "Kính gửi / 致:" : "Kính gửi:"}
            </strong>{" "}
            <span className="text-slate-900">
              {sanitizedQuote.customerName || "Quý Khách hàng"}
            </span>
          </p>
          <p>
            <strong className="text-slate-700">
              {isBilingual ? "Hiệu lực (15 ngày) / 有效期:" : "Hiệu lực (15 ngày):"}
            </strong>{" "}
            <span className="text-slate-900">
              {formatDateVN(sanitizedQuote.validUntil)}
            </span>
          </p>
          <p>
            <strong className="text-slate-700">
              {isBilingual ? "Người liên hệ / 联系人:" : "Người liên hệ:"}
            </strong>{" "}
            <span className="text-slate-900">
              {sanitizedQuote.contactPerson || "-"}
            </span>
          </p>
          <p>
            <strong className="text-slate-700">
              {isBilingual ? "Điều kiện & Tiền tệ:" : "Điều kiện giá & Tiền tệ:"}
            </strong>{" "}
            <span className="font-mono font-semibold text-slate-900">
              {sanitizedQuote.pricingTerm}
            </span>{" "}
            ·{" "}
            <span
              className={`inline-block rounded px-1.5 py-0.5 font-mono font-bold transition-colors duration-300 print:bg-transparent print:p-0 print:text-slate-900 ${
                currencyHighlighted
                  ? "bg-[#14534B] text-white"
                  : "text-slate-900"
              }`}
            >
              {sanitizedQuote.currency}
            </span>
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-slate-900 text-white print:bg-slate-800">
                <th className="w-10 border border-slate-300 px-2 py-2 text-center">
                  {isBilingual ? "STT" : "STT"}
                </th>
                <th className="w-28 border border-slate-300 px-2 py-2 text-left">
                  {isBilingual ? "Mã SP / CTY" : "Mã SP / CTY"}
                </th>
                <th className="border border-slate-300 px-2 py-2 text-left">
                  {isBilingual ? "Tên vải & Quy cách sợi / 品名规格" : "Tên vải & Thông số kỹ thuật"}
                </th>
                <th className="w-14 border border-slate-300 px-2 py-2 text-center">
                  {isBilingual ? "ĐVT" : "ĐVT"}
                </th>
                <th className="w-20 border border-slate-300 px-2 py-2 text-right">
                  {isBilingual ? "SL / 数量" : "Số lượng"}
                </th>
                <th className="w-28 border border-slate-300 px-2 py-2 text-right">
                  {`Đơn giá ${sanitizedQuote.pricingTerm} (${sanitizedQuote.currency})`}
                </th>
                <th className="w-32 border border-slate-300 px-2 py-2 text-right">
                  {isBilingual
                    ? `Thành tiền (${sanitizedQuote.currency})`
                    : `Thành tiền (${sanitizedQuote.currency})`}
                </th>
              </tr>
            </thead>
            <tbody>
              {sanitizedQuote.items.map((item) => (
                <tr key={item.index}>
                  <td className="border border-slate-300 px-2 py-2.5 text-center font-mono">
                    {item.index}
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 font-mono text-[11px] text-slate-800">
                    <div className="font-semibold">{item.productCode}</div>
                    <div className="text-slate-500">{item.companyCode}</div>
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-slate-800">
                    <div className="font-semibold text-slate-900">{item.name}</div>
                    <div className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                      <div>Quy cách sợi: {item.yarnSpec}</div>
                      <div>Thành phần: {item.fabricComposition}</div>
                      <div>Khổ vải: {item.fabricWidth} · Khối lượng: {item.fabricWeight}</div>
                      <div>Hậu chỉnh lý: {item.finishingLabel}</div>
                    </div>
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-center">
                    {item.unit}
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-right font-mono tabular-nums">
                    {formatNumber(item.quantity, 0)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-right font-mono tabular-nums">
                    {formatMoneyPlain(item.unitPrice, sanitizedQuote.currency)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatMoneyPlain(item.totalPrice, sanitizedQuote.currency)}
                  </td>
                </tr>
              ))}
              <tr>
                <td
                  colSpan={6}
                  className="border border-slate-300 px-3 py-2 text-right font-semibold text-slate-700"
                >
                  {isBilingual ? "Cộng tiền hàng / 小计" : "Cộng tiền hàng"}
                </td>
                <td className="border border-slate-300 px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                  {formatMoneyPlain(
                    sanitizedQuote.subtotal,
                    sanitizedQuote.currency
                  )}
                </td>
              </tr>
              <tr>
                <td
                  colSpan={6}
                  className="border border-slate-300 px-3 py-2 text-right font-semibold text-slate-700"
                >
                  {isBilingual
                    ? `Thuế VAT (${sanitizedQuote.vatPercent}%) / 增值税`
                    : `Thuế VAT (${sanitizedQuote.vatPercent}%)`}
                </td>
                <td className="border border-slate-300 px-2.5 py-2 text-right font-mono font-semibold tabular-nums">
                  {formatMoneyPlain(
                    sanitizedQuote.vatAmount,
                    sanitizedQuote.currency
                  )}
                </td>
              </tr>
              <tr className="bg-blue-50/70">
                <td
                  colSpan={6}
                  className="border border-slate-300 px-3 py-2.5 text-right text-sm font-bold text-blue-900"
                >
                  {isBilingual
                    ? `Tổng cộng thanh toán (${sanitizedQuote.currency}) / 总计`
                    : `Tổng cộng thanh toán (${sanitizedQuote.currency})`}
                </td>
                <td className="border border-slate-300 px-2.5 py-2.5 text-right font-mono text-sm font-bold tabular-nums text-blue-900">
                  {formatMoneyPlain(
                    sanitizedQuote.grandTotal,
                    sanitizedQuote.currency
                  )}{" "}
                  {sanitizedQuote.currency}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-5 space-y-1.5 text-xs text-slate-700">
          <p>
            <strong>
              {isBilingual
                ? "Điều khoản thanh toán / 付款条件:"
                : "Điều khoản thanh toán:"}
            </strong>{" "}
            {sanitizedQuote.paymentTerms || "-"}
          </p>
          <p>
            <strong>
              {isBilingual
                ? "Điều kiện giao hàng / 交货条件:"
                : "Điều kiện giao hàng:"}
            </strong>{" "}
            {sanitizedQuote.deliveryTerms || "-"}
          </p>
          {sanitizedQuote.notes && (
            <p>
              <strong>{isBilingual ? "Ghi chú / 备注:" : "Ghi chú:"}</strong>{" "}
              {sanitizedQuote.notes}
            </p>
          )}
        </div>
      </div>

      {/* Native <dialog> for Column Mapping Preview */}
      <dialog
        ref={mappingDialogRef}
        aria-labelledby="column-mapping-title"
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h1
              id="column-mapping-title"
              className="text-base font-semibold text-slate-900"
            >
              Xem trước & Chỉnh ánh xạ cột file Word (.docx)
            </h1>
            <p className="text-xs text-slate-500">
              Kiểm tra và điều chỉnh cột nào trong file mẫu nhận dữ liệu bán hàng nào trước khi xuất.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMappingOpen(false)}
            aria-label="Đóng cửa sổ ánh xạ cột"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="w-16 px-3 py-2 text-center">Cột #</th>
                  <th className="px-3 py-2">Tiêu đề đọc được trong Word</th>
                  <th className="px-3 py-2">Dữ liệu đổ vào</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {columnOverrides.map((col) => (
                  <tr key={col.colIndex}>
                    <td className="px-3 py-2 text-center font-mono text-slate-500">
                      {col.colIndex + 1}
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {col.headerText}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={col.mappedField}
                        onChange={(e) =>
                          handleColumnFieldChange(
                            col.colIndex,
                            e.target.value as DocxColumnField
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        {COLUMN_FIELD_LABELS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={() => setMappingOpen(false)}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Xác nhận ánh xạ
          </button>
        </div>
      </dialog>
    </section>
  );
}
