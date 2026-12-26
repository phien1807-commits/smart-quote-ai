"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, RefreshCw, Save, Settings2, X } from "lucide-react";
import type { AppSettings, Currency, GeminiModel } from "@/types";
import { FALLBACK_MODELS } from "@/lib/geminiExtractor";
import { fetchLiveExchangeRates } from "@/lib/exchangeRateService";

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onClose: () => void;
  onSave: (next: AppSettings) => void;
}

export function SettingsModal({
  open,
  settings,
  onClose,
  onSave,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [fetchingRates, setFetchingRates] = useState(false);
  const [rateMessage, setRateMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const handleFetchRates = async () => {
    setFetchingRates(true);
    setRateMessage(null);
    try {
      const result = await fetchLiveExchangeRates();
      setDraft((prev) => ({
        ...prev,
        exchangeRates: result.rates,
        ratesUpdatedAt: result.updatedAt,
        ratesSource: result.source,
      }));
      setRateMessage({
        type: "ok",
        text: `Đã cập nhật: 1 USD = ${result.rates.USD.toLocaleString("vi-VN")} ₫ • 1 CNY = ${result.rates.CNY.toLocaleString("vi-VN")} ₫ (${result.source})`,
      });
    } catch (err) {
      setRateMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể cập nhật tỷ giá.",
      });
    } finally {
      setFetchingRates(false);
    }
  };

  useEffect(() => {
    setDraft(settings);
  }, [settings, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for browsers lacking native closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      onClose();
    };

    dialog.addEventListener("close", handleClose);

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!("closedBy" in HTMLDialogElement.prototype)) {
        pressedOutside = isOutside(e);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (
        !("closedBy" in HTMLDialogElement.prototype) &&
        pressedOutside &&
        isOutside(e)
      ) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      apiKey: draft.apiKey.trim(),
      exchangeRates: {
        USD: Math.max(1, Number(draft.exchangeRates.USD) || 25450),
        CNY: Math.max(1, Number(draft.exchangeRates.CNY) || 3520),
      },
    });
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-dialog-title"
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 backdrop:backdrop-blur-[2px]"
    >
      <form onSubmit={handleSubmit}>
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Settings2 className="h-5 w-5" />
            </div>
            <div>
              <h1
                id="settings-dialog-title"
                className="text-base font-semibold text-slate-900"
              >
                Cấu hình Hệ thống & Tỷ giá
              </h1>
              <p className="text-xs text-slate-500">
                Lưu cục bộ trên trình duyệt (localStorage), không gửi lên máy chủ trung gian.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          {/* API Key */}
          <div>
            <label
              htmlFor="gemini-api-key"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-800"
            >
              <KeyRound className="h-4 w-4 text-blue-600" />
              Gemini API Key
            </label>
            <div className="relative">
              <input
                id="gemini-api-key"
                type={showKey ? "text" : "password"}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="AIzaSy..."
                autoFocus
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 font-mono text-sm text-slate-900 transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? "Ẩn API Key" : "Hiện API Key"}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Dùng để bóc tách ảnh chụp hóa đơn, PDF, Excel, tin nhắn Zalo/WeChat trực tiếp từ trình duyệt.
            </p>
          </div>

          {/* Model Selection */}
          <div>
            <label
              htmlFor="gemini-model-select"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Model AI ưu tiên (Tự động dự phòng khi gặp lỗi 503/429)
            </label>
            <select
              id="gemini-model-select"
              value={draft.defaultModel}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  defaultModel: e.target.value as GeminiModel,
                })
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            >
              {FALLBACK_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                  {m === "gemini-2.5-flash" ? " (Khuyên dùng)" : ""}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              Chuỗi dự phòng tự động: Retry 3 lần (2s/4s/8s) → chuyển lần lượt qua 3 model Flash.
            </p>
          </div>

          {/* Exchange Rates */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-800">
                  Tỷ giá quy đổi ngoại tệ sang VND
                </h2>
                <p className="text-[11px] text-slate-500">
                  {draft.ratesUpdatedAt
                    ? `Cập nhật: ${new Date(draft.ratesUpdatedAt).toLocaleString("vi-VN")}${draft.ratesSource ? ` • ${draft.ratesSource}` : ""}`
                    : "Nhập tay hoặc bấm nút để lấy tỷ giá thực tế"}
                </p>
              </div>
              <button
                type="button"
                disabled={fetchingRates}
                onClick={handleFetchRates}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 shadow-xs transition hover:bg-blue-50 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${fetchingRates ? "animate-spin" : ""}`}
                />
                {fetchingRates ? "Đang lấy..." : "Cập nhật tự động"}
              </button>
            </div>
            {rateMessage && (
              <p
                className={`mb-3 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                  rateMessage.type === "ok"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {rateMessage.text}
              </p>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="rate-usd"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  1 USD → VND
                </label>
                <input
                  id="rate-usd"
                  type="number"
                  min={1}
                  step="any"
                  value={draft.exchangeRates.USD}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      exchangeRates: {
                        ...draft.exchangeRates,
                        USD: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="rate-cny"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  1 CNY (Nhân dân tệ) → VND
                </label>
                <input
                  id="rate-cny"
                  type="number"
                  min={1}
                  step="any"
                  value={draft.exchangeRates.CNY}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      exchangeRates: {
                        ...draft.exchangeRates,
                        CNY: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-right font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Quote Currency */}
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-800">
              Đơn vị tiền tệ báo giá mặc định
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(["VND", "USD", "CNY"] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setDraft({ ...draft, quoteCurrency: cur })}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    draft.quoteCurrency === cur
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {cur === "VND"
                    ? "VND (₫)"
                    : cur === "USD"
                    ? "USD ($)"
                    : "CNY (¥)"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Hủy
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-800"
          >
            <Save className="h-4 w-4" />
            Lưu cấu hình
          </button>
        </div>
      </form>
    </dialog>
  );
}
