"use client";

import React, { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, RefreshCw, Save, Settings2, X } from "lucide-react";
import type { AiProvider, AppSettings, Currency } from "@/types";
import { AI_PROVIDER_LIST, fetchProviderModels } from "@/lib/geminiExtractor";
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
  const [visibleKeys, setVisibleKeys] = useState<Record<AiProvider, boolean>>({
    gemini: false,
    groq: false,
    openai: false,
    openrouter: false,
  });
  const [fetchingRates, setFetchingRates] = useState(false);
  const [savingAndDiscovering, setSavingAndDiscovering] = useState(false);
  const [rateMessage, setRateMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [modelMessage, setModelMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    setDraft(settings);
    setRateMessage(null);
    setModelMessage(null);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAndDiscovering(true);
    setModelMessage(null);

    const cleanedKeys = {
      gemini: draft.apiKeys.gemini.trim(),
      groq: draft.apiKeys.groq.trim(),
      openai: draft.apiKeys.openai.trim(),
      openrouter: draft.apiKeys.openrouter.trim(),
    };

    const nextSettings: AppSettings = {
      ...draft,
      apiKeys: cleanedKeys,
      exchangeRates: {
        USD: Math.max(1, Number(draft.exchangeRates.USD) || 25450),
        CNY: Math.max(1, Number(draft.exchangeRates.CNY) || 3520),
      },
    };

    // Automatically discover live models for the active provider when saving if API key is present
    const activeProvider = nextSettings.provider;
    const activeKey = cleanedKeys[activeProvider];
    if (activeKey) {
      try {
        const models = await fetchProviderModels(activeProvider, activeKey);
        const currentSelected = nextSettings.selectedModels[activeProvider];
        const stillExists = models.some((m) => m.id === currentSelected);
        nextSettings.discoveredModels = {
          ...nextSettings.discoveredModels,
          [activeProvider]: models,
        };
        nextSettings.selectedModels = {
          ...nextSettings.selectedModels,
          [activeProvider]: stillExists ? currentSelected : (models[0]?.id ?? ""),
        };
      } catch (err) {
        // Save keys & rates anyway, but show clear feedback about model fetch failure
        onSave(nextSettings);
        setModelMessage({
          type: "err",
          text:
            err instanceof Error
              ? err.message
              : "Đã lưu API Key nhưng chưa tải được danh sách model.",
        });
        setSavingAndDiscovering(false);
        return;
      }
    } else {
      // Clear cached models if user cleared the key
      nextSettings.discoveredModels = {
        ...nextSettings.discoveredModels,
        [activeProvider]: [],
      };
      nextSettings.selectedModels = {
        ...nextSettings.selectedModels,
        [activeProvider]: "",
      };
    }

    onSave(nextSettings);
    setSavingAndDiscovering(false);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="settings-dialog-title"
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto w-[95vw] max-w-xl rounded-2xl border border-[#DDD8CE] bg-white p-0 text-[#171614] shadow-2xl backdrop:bg-slate-900/50 backdrop:backdrop-blur-[2px]"
    >
      <form onSubmit={handleSubmit}>
        <div className="flex items-center justify-between border-b border-[#DDD8CE] bg-[#F6F4EF] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#14534B]/10 text-[#14534B]">
              <Settings2 aria-hidden="true" className="h-5 w-5" />
            </div>
            <div>
              <h1
                id="settings-dialog-title"
                className="text-base font-semibold text-[#171614]"
              >
                Cấu hình API Key (Đa Provider) &amp; Tỷ giá
              </h1>
              <p className="text-xs text-[#5C5852]">
                Lưu cục bộ trên trình duyệt (localStorage). Model được tự động lấy động từ API Key.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cài đặt"
            className="rounded-lg p-1.5 text-[#5C5852] transition hover:bg-[#EFECE4] hover:text-[#171614]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-5 overflow-y-auto px-6 py-5">
          {/* Active Provider Selection */}
          <div>
            <label
              htmlFor="settings-provider-select"
              className="mb-1.5 block text-xs font-semibold text-[#171614]"
            >
              AI Provider đang sử dụng
            </label>
            <select
              id="settings-provider-select"
              value={draft.provider}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  provider: e.target.value as AiProvider,
                })
              }
              className="w-full rounded-lg border border-[#DDD8CE] bg-white px-3.5 py-2 text-sm text-[#171614] focus:border-[#14534B] focus:outline-none"
            >
              {AI_PROVIDER_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Per-Provider API Keys */}
          <div className="space-y-3 rounded-xl border border-[#DDD8CE] bg-[#F6F4EF]/70 p-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-[#171614]">
              <KeyRound aria-hidden="true" className="h-4 w-4 text-[#14534B]" />
              <span>API Key theo từng Provider</span>
            </div>

            {modelMessage && (
              <p
                className={`rounded-lg px-3 py-2 text-xs font-medium ${
                  modelMessage.type === "ok"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {modelMessage.text}
              </p>
            )}

            <div className="space-y-3">
              {AI_PROVIDER_LIST.map((p) => {
                const isSelected = draft.provider === p.id;
                const count = draft.discoveredModels[p.id]?.length ?? 0;
                return (
                  <div
                    key={p.id}
                    className={`rounded-lg border p-3 transition-colors ${
                      isSelected
                        ? "border-[#14534B]/40 bg-white"
                        : "border-[#DDD8CE] bg-white/70"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label
                        htmlFor={`api-key-${p.id}`}
                        className="text-xs font-semibold text-[#171614]"
                      >
                        {p.name}
                        {isSelected && (
                          <span className="ml-1.5 rounded bg-[#14534B]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#14534B]">
                            Đang chọn
                          </span>
                        )}
                      </label>
                      <span className="text-[11px] text-[#5C5852]">
                        {count > 0 ? `${count} model đã tải` : p.keyHint}
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        id={`api-key-${p.id}`}
                        type={visibleKeys[p.id] ? "text" : "password"}
                        value={draft.apiKeys[p.id]}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            apiKeys: {
                              ...draft.apiKeys,
                              [p.id]: e.target.value,
                            },
                          })
                        }
                        placeholder={p.keyPlaceholder}
                        className="w-full rounded-lg border border-[#DDD8CE] bg-white py-2 pr-10 pl-3 font-mono text-xs text-[#171614] focus:border-[#14534B] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleKeys((prev) => ({
                            ...prev,
                            [p.id]: !prev[p.id],
                          }))
                        }
                        aria-label={
                          visibleKeys[p.id]
                            ? `Ẩn API Key ${p.name}`
                            : `Hiện API Key ${p.name}`
                        }
                        className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-[#5C5852] hover:text-[#171614]"
                      >
                        {visibleKeys[p.id] ? (
                          <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />
                        ) : (
                          <Eye aria-hidden="true" className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Exchange Rates */}
          <div className="rounded-xl border border-[#DDD8CE] bg-[#F6F4EF]/70 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#171614]">
                  Tỷ giá quy đổi ngoại tệ sang VND
                </h2>
                <p className="text-[11px] text-[#5C5852]">
                  {draft.ratesUpdatedAt
                    ? `Cập nhật: ${new Date(draft.ratesUpdatedAt).toLocaleString("vi-VN")}${draft.ratesSource ? ` • ${draft.ratesSource}` : ""}`
                    : "Nhập tay hoặc bấm nút để lấy tỷ giá thực tế"}
                </p>
              </div>
              <button
                type="button"
                disabled={fetchingRates}
                onClick={handleFetchRates}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#14534B]/30 bg-white px-2.5 py-1.5 text-xs font-medium text-[#14534B] transition hover:bg-[#14534B] hover:text-white disabled:opacity-60"
              >
                <RefreshCw
                  aria-hidden="true"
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
                  className="mb-1 block text-xs font-medium text-[#5C5852]"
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
                  className="w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-right font-mono text-sm tabular-nums text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="rate-cny"
                  className="mb-1 block text-xs font-medium text-[#5C5852]"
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
                  className="w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-right font-mono text-sm tabular-nums text-[#171614] focus:border-[#14534B] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Quote Currency */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[#171614]">
              Đơn vị tiền tệ báo giá mặc định
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(["VND", "USD", "CNY"] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setDraft({ ...draft, quoteCurrency: cur })}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    draft.quoteCurrency === cur
                      ? "border-[#14534B] bg-[#14534B]/10 text-[#14534B]"
                      : "border-[#DDD8CE] bg-white text-[#171614] hover:bg-[#EFECE4]"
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

        <div className="flex items-center justify-end gap-2.5 border-t border-[#DDD8CE] bg-[#F6F4EF] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DDD8CE] bg-white px-4 py-2 text-sm font-medium text-[#171614] transition hover:bg-[#EFECE4]"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={savingAndDiscovering}
            className="inline-flex items-center gap-2 rounded-lg bg-[#14534B] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#0F3F39] disabled:opacity-60"
          >
            {savingAndDiscovering ? (
              <RefreshCw aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : (
              <Save aria-hidden="true" className="h-4 w-4" />
            )}
            {savingAndDiscovering
              ? "Đang lưu & tải Model..."
              : "Lưu & Tải danh sách Model"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
