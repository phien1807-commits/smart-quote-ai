"use client";

import React, { useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import type {
  AppSettings,
  CostCategory,
  CostItem,
  Currency,
  ExtractedCostDraft,
} from "@/types";
import { AI_PROVIDERS, extractCostsWithAi } from "@/lib/geminiExtractor";
import { createId, formatFileSize } from "@/lib/format";

interface AiCostExtractorProps {
  settings: AppSettings;
  onOpenSettings: () => void;
  onImportToCosting: (items: CostItem[]) => void;
}

const SAMPLE_ZALO_TEXT = `Báo giá đầu vào vải Linen / Satin từ xưởng dệt nhuộm:
1. Sợi dọc Polyester 75D (định mức 0.12 kg/m): 52,000 VND/kg, hao hụt 3%
2. Sợi ngang Spandex 40D + Poly 100D (0.08 kg/m): 22.5 CNY/kg, hao hụt 4%
3. Giá dệt vải Satin: 8,500 VND/mét
4. Giá nhuộm + hóa chất nhuộm + phụ liệu cầm màu, giữ màu: 9,200 VND/mét
5. Hậu chỉnh lý giặt mềm & định hình nhiệt: 3,500 VND/mét
6. Khấu hao máy dệt/máy nhuộm (5 ngày): 650,000 VND/ngày
7. Vận chuyển & thủ tục ra cảng FOB (nguyên lô): 3,800,000 VND/chuyến`;

const CATEGORY_OPTIONS: { value: CostCategory; label: string }[] = [
  { value: "raw_material", label: "Giá sợi (Nguyên liệu)" },
  { value: "processing", label: "Dệt, Nhuộm & Hóa chất / Phụ liệu" },
  { value: "shipping", label: "Vận chuyển & Logistics (FOB)" },
  { value: "warehousing", label: "Khấu hao máy móc & Lưu kho" },
];

export function AiCostExtractor({
  settings,
  onOpenSettings,
  onImportToCosting,
}: AiCostExtractorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [pastedText, setPastedText] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usedModel, setUsedModel] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ExtractedCostDraft[]>([]);

  const activeProviderCfg = AI_PROVIDERS[settings.provider];
  const activeKey = settings.apiKeys[settings.provider] ?? "";
  const activeModel = settings.selectedModels[settings.provider] ?? "";

  const handleFilesAdded = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const next = Array.from(fileList);
    setFiles((prev) => [...prev, ...next]);
    setErrorMsg(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFilesAdded(e.dataTransfer.files);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleExtract = async () => {
    if (!activeKey.trim()) {
      setErrorMsg(
        `Chưa có API Key cho ${activeProviderCfg.name}. Vui lòng mở Cài đặt (nút API Key trên Header) để nhập.`
      );
      onOpenSettings();
      return;
    }

    if (!activeModel.trim()) {
      setErrorMsg(
        `Chưa có Model cho ${activeProviderCfg.name}. Vui lòng bấm "Làm mới Model" trên thanh Header rồi chọn model.`
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(`Đang khởi chạy bóc tách bằng ${activeModel}...`);
    setUsedModel(null);

    try {
      const result = await extractCostsWithAi({
        provider: settings.provider,
        apiKey: activeKey,
        modelId: activeModel,
        files,
        pastedText,
        onStatus: (msg) => setStatusMsg(msg),
      });
      setDrafts(result.items);
      setUsedModel(`${AI_PROVIDERS[result.usedProvider].name} / ${result.usedModel}`);
      setStatusMsg(
        result.items.length > 0
          ? `Đã bóc tách thành công ${result.items.length} hạng mục bằng ${result.usedModel}.`
          : "AI không tìm thấy hạng mục chi phí nào trong tài liệu."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Đã xảy ra lỗi khi gọi API bóc tách chi phí."
      );
      setStatusMsg(null);
    } finally {
      setLoading(false);
    }
  };

  const updateDraft = <K extends keyof ExtractedCostDraft>(
    id: string,
    field: K,
    value: ExtractedCostDraft[K]
  ) => {
    setDrafts((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((row) => row.id !== id));
  };

  const handleCommitToCosting = () => {
    const selected = drafts.filter((d) => d.selected);
    if (selected.length === 0) return;

    const costItems: CostItem[] = selected.map((d) => ({
      id: createId("cost"),
      name: d.name,
      category: d.category,
      unit: d.unit,
      quantity: d.quantity,
      unit_price: d.unit_price,
      currency: d.currency,
      wastage_percent: d.category === "raw_material" ? d.wastage_percent : 0,
      shipping_mode: d.category === "shipping" ? "per_batch" : undefined,
      warehousing_mode: d.category === "warehousing" ? "duration" : undefined,
    }));

    onImportToCosting(costItems);
    setDrafts([]);
    setStatusMsg(
      `Đã đưa ${costItems.length} hạng mục vào Bảng tính Giá thành.`
    );
  };

  const getFileIcon = (file: File) => {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (ext === "xlsx" || ext === "xls" || ext === "csv") {
      return <FileSpreadsheet className="h-4 w-4 text-emerald-600" />;
    }
    if (file.type.startsWith("image/") || ["png", "jpg", "jpeg", "webp"].includes(ext)) {
      return <ImageIcon className="h-4 w-4 text-blue-600" />;
    }
    return <FileText className="h-4 w-4 text-rose-600" />;
  };

  return (
    <section
      aria-labelledby="ai-extractor-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold text-white">
              1
            </span>
            <h2
              id="ai-extractor-heading"
              className="text-base font-semibold text-slate-900"
            >
              Bóc tách chi phí tự động bằng AI (AI Cost Extractor)
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Tải lên ảnh chụp hóa đơn/bảng giá (.jpg, .png), file .pdf, .xlsx/.csv hoặc dán tin nhắn báo giá từ Zalo/WeChat.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPastedText(SAMPLE_ZALO_TEXT)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
        >
          Dán tin nhắn mẫu (Zalo/WeChat)
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`flex min-h-[152px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition ${
            isDragging
              ? "border-blue-600 bg-blue-50/70"
              : "border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".jpg,.jpeg,.png,.webp,.pdf,.xlsx,.xls,.csv"
            onChange={(e) => handleFilesAdded(e.target.files)}
            className="hidden"
          />
          <UploadCloud className="mb-2 h-8 w-8 text-blue-600" />
          <p className="text-sm font-medium text-slate-800">
            Kéo & thả nhiều tệp vào đây, hoặc bấm để chọn
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Hỗ trợ đồng thời: JPG, PNG, PDF, XLSX, CSV
          </p>
        </div>

        {/* Text paste area */}
        <div className="flex flex-col">
          <label
            htmlFor="ai-paste-input"
            className="mb-1.5 text-xs font-medium text-slate-700"
          >
            Hoặc dán trực tiếp nội dung báo giá (Zalo / WeChat / Email)
          </label>
          <textarea
            id="ai-paste-input"
            rows={5}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Ví dụ: Vỏ nhựa ABS 45,000đ/kg (0.3kg/sp, hao hụt 3%), Gia công 8,000đ/cái, Ship nội địa 1,500,000đ/chuyến..."
            className="min-h-[126px] w-full flex-1 resize-y rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>
      </div>

      {/* Attached files list */}
      {files.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {files.map((f, idx) => (
            <div
              key={`${f.name}-${idx}`}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
            >
              {getFileIcon(f)}
              <span className="max-w-[200px] truncate font-medium">
                {f.name}
              </span>
              <span className="text-slate-400">({formatFileSize(f.size)})</span>
              <button
                type="button"
                onClick={() => removeFile(idx)}
                aria-label={`Xóa tệp ${f.name}`}
                className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Action bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          {loading && statusMsg && (
            <span className="inline-flex items-center gap-1.5 text-blue-700">
              <Loader2 className="h-4 w-4 animate-spin" />
              {statusMsg}
            </span>
          )}
          {!loading && statusMsg && !errorMsg && (
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              {statusMsg}
            </span>
          )}
          {errorMsg && (
            <span className="inline-flex items-center gap-1.5 text-rose-600">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {errorMsg}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleExtract}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          AI Bóc tách chi phí
        </button>
      </div>

      {/* Draft review table */}
      {drafts.length > 0 && (
        <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Bảng nháp kết quả AI bóc tách ({drafts.length} mục)
              </h3>
              <p className="text-xs text-slate-500">
                Rà soát, sửa nhanh trực tiếp các trường trước khi đưa vào bảng tính giá thành.
                {usedModel ? ` (Model: ${usedModel})` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCommitToCosting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <ArrowDownToLine className="h-4 w-4" />
              Đưa vào bảng tính giá thành (
              {drafts.filter((d) => d.selected).length})
            </button>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label="Bảng nháp chi phí AI bóc tách"
            className="overflow-x-auto rounded-lg border border-slate-200 bg-white"
          >
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="w-9 px-2.5 py-2 text-center">Chọn</th>
                  <th className="px-2.5 py-2">Tên nguyên liệu / Dịch vụ</th>
                  <th className="w-44 px-2.5 py-2">Nhóm chi phí</th>
                  <th className="w-20 px-2.5 py-2">ĐVT</th>
                  <th className="w-24 px-2.5 py-2 text-right">Định mức/SL</th>
                  <th className="w-32 px-2.5 py-2 text-right">Đơn giá gốc</th>
                  <th className="w-20 px-2.5 py-2">Tiền tệ</th>
                  <th className="w-20 px-2.5 py-2 text-right">Hao hụt %</th>
                  <th className="w-9 px-2 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {drafts.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-2.5 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) =>
                          updateDraft(row.id, "selected", e.target.checked)
                        }
                        aria-label={`Chọn ${row.name}`}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) =>
                          updateDraft(row.id, "name", e.target.value)
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-slate-900 hover:border-slate-200 focus:border-blue-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={row.category}
                        onChange={(e) =>
                          updateDraft(
                            row.id,
                            "category",
                            e.target.value as CostCategory
                          )
                        }
                        className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-slate-800 focus:border-blue-500 focus:outline-none"
                      >
                        {CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={row.unit}
                        onChange={(e) =>
                          updateDraft(row.id, "unit", e.target.value)
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-slate-800 hover:border-slate-200 focus:border-blue-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={row.quantity}
                        onChange={(e) =>
                          updateDraft(
                            row.id,
                            "quantity",
                            Number(e.target.value)
                          )
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-right font-mono tabular-nums text-slate-900 hover:border-slate-200 focus:border-blue-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={row.unit_price}
                        onChange={(e) =>
                          updateDraft(
                            row.id,
                            "unit_price",
                            Number(e.target.value)
                          )
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-right font-mono tabular-nums text-slate-900 hover:border-slate-200 focus:border-blue-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={row.currency}
                        onChange={(e) =>
                          updateDraft(
                            row.id,
                            "currency",
                            e.target.value as Currency
                          )
                        }
                        className="w-full rounded border border-slate-200 bg-white px-1.5 py-1 text-slate-800 focus:border-blue-500 focus:outline-none"
                      >
                        <option value="VND">VND</option>
                        <option value="USD">USD</option>
                        <option value="CNY">CNY</option>
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={row.wastage_percent}
                        onChange={(e) =>
                          updateDraft(
                            row.id,
                            "wastage_percent",
                            Number(e.target.value)
                          )
                        }
                        className="w-full rounded border border-transparent px-1.5 py-1 text-right font-mono tabular-nums text-slate-900 hover:border-slate-200 focus:border-blue-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => removeDraft(row.id)}
                        aria-label="Xóa dòng nháp"
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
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
