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

  const handleExportExcel = () => {
    const blob = generateInternalAndQuoteExcel({
      items,
      simulation,
      summary,
      rates,
      customer,
      sanitizedQuote,
    });
    const safeNo = (customer.quoteNo || "ChietTinh").replace(/[^\w-]/g, "_");
    downloadBlob(blob, `${safeNo}_GiaVon_BaoGia.xlsx`);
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
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tên sản phẩm / Dịch vụ hiển thị trên báo giá (Tiếng Việt)
                </label>
                <input
                  type="text"
                  value={customer.productName}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, productName: e.target.value })
                  }
                  placeholder="VD: Hộp đựng thực phẩm nhựa PP cao cấp in logo"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                />
              </div>

              {isBilingual && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tên sản phẩm tiếng Trung (品名 - chế độ Song ngữ Việt – Trung)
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
                    placeholder="VD: 食品级PP保鲜盒（定制LOGO）"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Quy cách / Thông số (规格)
                </label>
                <input
                  type="text"
                  value={customer.productSpec}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, productSpec: e.target.value })
                  }
                  placeholder="VD: 150x100x50mm, 500ml"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Đơn vị tính thành phẩm (ĐVT)
                </label>
                <input
                  type="text"
                  value={customer.productUnit}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, productUnit: e.target.value })
                  }
                  placeholder="Cái / Bộ / Hộp"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tên công ty Khách hàng
                </label>
                <input
                  type="text"
                  value={customer.companyName}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, companyName: e.target.value })
                  }
                  placeholder="Công ty TNHH Thương mại ABC"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Số báo giá
                </label>
                <input
                  type="text"
                  value={customer.quoteNo}
                  onChange={(e) =>
                    onChangeCustomer({ ...customer, quoteNo: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Ngày báo giá
                  </label>
                  <input
                    type="date"
                    value={customer.quoteDate}
                    onChange={(e) =>
                      onChangeCustomer({ ...customer, quoteDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Hiệu lực đến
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
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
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

            {/* 3 Export Buttons */}
            <div
              id="export-actions-box"
              className="scroll-mt-24 space-y-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
            >
              <p className="text-xs font-semibold text-[#0F172A]">
                Xuất tài liệu (100% xử lý trên trình duyệt)
              </p>

              <button
                type="button"
                disabled={exportingWord}
                onClick={handleExportWord}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0369A1] px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors duration-200 hover:bg-[#075985] disabled:opacity-60"
              >
                <FileText aria-hidden="true" className="h-4 w-4" />
                {exportingWord
                  ? "Đang tạo file Word..."
                  : storedTemplate
                  ? "Xuất Word (.docx) theo mẫu Công ty"
                  : "Xuất Word (.docx) (Mẫu mặc định)"}
              </button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-200 hover:bg-emerald-700"
                >
                  <FileSpreadsheet aria-hidden="true" className="h-4 w-4" />
                  Xuất Excel (.xlsx)
                </button>

                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 shadow-xs transition-colors duration-200 hover:bg-slate-100"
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
        className={`print-sheet mx-auto max-w-[210mm] rounded-2xl border bg-white p-8 shadow-sm transition-all duration-300 print:m-0 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none print:ring-0 ${
          currencyHighlighted
            ? "border-[#0369A1] ring-4 ring-[#0369A1]/20"
            : "border-[#E2E8F0]"
        }`}
      >
        {currencyHighlighted && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex items-center justify-between rounded-lg border border-[#0369A1]/30 bg-[#0369A1]/10 px-3 py-2 text-xs font-semibold text-[#0369A1] print:hidden"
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
              {sanitizedQuote.senderCompany || "SMARTQUOTE ENTERPRISE"}
            </h3>
            <p className="text-xs text-slate-500">
              {sanitizedQuote.senderContact}
            </p>
          </div>
          <div className="text-right">
            <span className="inline-block rounded-md bg-blue-50 px-2.5 py-1 font-mono text-xs font-semibold text-blue-800 print:border print:border-slate-300 print:bg-transparent">
              {sanitizedQuote.quoteNo || "BG-001"}
            </span>
            <p className="mt-1 text-xs text-slate-500">
              {isBilingual ? "Ngày / 日期:" : "Ngày:"}{" "}
              {formatDateVN(sanitizedQuote.quoteDate)}
            </p>
          </div>
        </div>

        <div className="my-5 text-center">
          <h4 className="text-xl font-bold tracking-wide text-blue-900">
            {isBilingual ? "BẢNG BÁO GIÁ / 报价单" : "BẢNG BÁO GIÁ"}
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
              {isBilingual ? "Hiệu lực đến / 有效期:" : "Hiệu lực đến:"}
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
              {isBilingual ? "Tiền tệ / 币种:" : "Đơn vị tiền tệ:"}
            </strong>{" "}
            <span
              className={`inline-block rounded px-1.5 py-0.5 font-mono font-bold transition-colors duration-300 print:bg-transparent print:p-0 print:text-slate-900 ${
                currencyHighlighted
                  ? "bg-[#0369A1] text-white"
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
                <th className="w-12 border border-slate-300 px-2.5 py-2 text-center">
                  {isBilingual ? "STT / 序号" : "STT"}
                </th>
                <th className="border border-slate-300 px-2.5 py-2 text-left">
                  {isBilingual ? "Tên sản phẩm / 品名" : "Tên sản phẩm"}
                </th>
                <th className="border border-slate-300 px-2.5 py-2 text-left">
                  {isBilingual ? "Quy cách / 规格" : "Quy cách"}
                </th>
                <th className="w-16 border border-slate-300 px-2.5 py-2 text-center">
                  {isBilingual ? "ĐVT / 单位" : "ĐVT"}
                </th>
                <th className="w-24 border border-slate-300 px-2.5 py-2 text-right">
                  {isBilingual ? "SL / 数量" : "Số lượng"}
                </th>
                <th className="w-32 border border-slate-300 px-2.5 py-2 text-right">
                  {isBilingual
                    ? `Đơn giá (${sanitizedQuote.currency}) / 单价`
                    : `Đơn giá (${sanitizedQuote.currency})`}
                </th>
                <th className="w-36 border border-slate-300 px-2.5 py-2 text-right">
                  {isBilingual
                    ? `Thành tiền (${sanitizedQuote.currency}) / 金额`
                    : `Thành tiền (${sanitizedQuote.currency})`}
                </th>
              </tr>
            </thead>
            <tbody>
              {sanitizedQuote.items.map((item) => (
                <tr key={item.index}>
                  <td className="border border-slate-300 px-2.5 py-2.5 text-center font-mono">
                    {item.index}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2.5 font-medium text-slate-900">
                    {item.name}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2.5 text-slate-700">
                    {item.spec}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2.5 text-center">
                    {item.unit}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2.5 text-right font-mono tabular-nums">
                    {formatNumber(item.quantity, 0)}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2.5 text-right font-mono tabular-nums">
                    {formatMoneyPlain(item.unitPrice, sanitizedQuote.currency)}
                  </td>
                  <td className="border border-slate-300 px-2.5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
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
