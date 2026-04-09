export const API_BASE = import.meta.env.VITE_API_BASE?.replace(/\/+$/, "") ?? "/api";

export interface StockPreset {
  symbol: string;
  name: string;
  market: string;
}

export interface OhlcvCandle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorPoint {
  date: string;
  ma20: number | null;
  ma60: number | null;
  ma120: number | null;
  rsi: number | null;
}

export async function fetchJson<T>(path: string) {
  const response = await fetch(`${API_BASE}${path}`);
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(text || `Request failed (${response.status})`);
  }

  const data = (await response.json()) as T;
  return {
    data,
    source: response.headers.get("x-chart-source"),
  };
}

export function buildQuery(params: Record<string, string | number | boolean | undefined>) {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value == null) {
      continue;
    }
    searchParams.set(key, String(value));
  }
  const query = searchParams.toString();
  return query ? `?${query}` : "";
}

