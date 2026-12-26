import type { ExchangeRates } from "@/types";

export interface LiveExchangeRateResult {
  rates: ExchangeRates;
  updatedAt: string;
  source: string;
}

/**
 * Fetches live USD -> VND and CNY -> VND exchange rates from free, CORS-enabled
 * public APIs (no API key required) with automatic fallback.
 */
export async function fetchLiveExchangeRates(): Promise<LiveExchangeRateResult> {
  const errors: string[] = [];

  // Primary: open.er-api.com (ExchangeRate-API open endpoint)
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_utc?: string;
    };
    const vnd = data.rates?.VND;
    const cny = data.rates?.CNY;
    if (vnd && cny && vnd > 0 && cny > 0) {
      return {
        rates: {
          USD: Math.round(vnd),
          CNY: Math.round(vnd / cny),
        },
        updatedAt: new Date().toISOString(),
        source: "open.er-api.com",
      };
    }
    throw new Error("Thiếu dữ liệu tỷ giá VND/CNY");
  } catch (err) {
    errors.push(
      `open.er-api.com: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  // Fallback: jsDelivr currency-api
  try {
    const res = await fetch(
      "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json",
      { cache: "no-store" }
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      usd?: Record<string, number>;
    };
    const vnd = data.usd?.vnd;
    const cny = data.usd?.cny;
    if (vnd && cny && vnd > 0 && cny > 0) {
      return {
        rates: {
          USD: Math.round(vnd),
          CNY: Math.round(vnd / cny),
        },
        updatedAt: new Date().toISOString(),
        source: "currency-api (jsDelivr)",
      };
    }
    throw new Error("Thiếu dữ liệu tỷ giá VND/CNY");
  } catch (err) {
    errors.push(
      `currency-api: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  throw new Error(
    `Không thể lấy tỷ giá trực tuyến lúc này (${errors.join(" | ")}). Bạn vẫn có thể nhập tỷ giá bằng tay.`
  );
}
