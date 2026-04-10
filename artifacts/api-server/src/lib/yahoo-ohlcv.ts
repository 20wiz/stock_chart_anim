import YahooFinance from "yahoo-finance2";
import type { OhlcvRow } from "./mock-candles.js";

const yahooFinance = new YahooFinance();

type YahooChartQuote = {
  date: Date;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  volume: number | null;
};

type YahooChartArrayResult = {
  quotes: YahooChartQuote[];
};

/** 앱 내부 심볼 → Yahoo Finance 티커 */
export function toYahooSymbol(internalSymbol: string): string {
  if (internalSymbol === "KOSPI") return "^KS11";
  if (internalSymbol === "NASDAQ") return "^IXIC";
  if (/^\d{1,6}$/.test(internalSymbol)) {
    const padded = internalSymbol.padStart(6, "0");
    return `${padded}.KS`;
  }
  return internalSymbol.toUpperCase();
}

function ensurePeriodRange(fromDate: Date, toDate: Date): { period1: Date; period2: Date } {
  const period1 = new Date(fromDate);
  period1.setUTCHours(0, 0, 0, 0);
  const period2 = new Date(toDate);
  period2.setUTCHours(23, 59, 59, 999);
  if (period2.getTime() <= period1.getTime()) {
    period2.setTime(period1.getTime() + 86_400_000);
  }
  return { period1, period2 };
}

/**
 * Yahoo Finance 일봉. 비거래일·null 봉은 제외.
 */
export async function fetchYahooDailyOhlcv(
  internalSymbol: string,
  fromDate: Date,
  toDate: Date,
): Promise<OhlcvRow[]> {
  const yahooSymbol = toYahooSymbol(internalSymbol);
  const { period1, period2 } = ensurePeriodRange(fromDate, toDate);

  const result = (await yahooFinance.chart(yahooSymbol, {
    period1,
    period2,
    interval: "1d",
    includePrePost: false,
  })) as YahooChartArrayResult;

  const quotes = result.quotes ?? [];
  const rows: OhlcvRow[] = [];

  for (const q of quotes) {
    if (
      q.open == null ||
      q.high == null ||
      q.low == null ||
      q.close == null ||
      Number.isNaN(q.open) ||
      Number.isNaN(q.close)
    ) {
      continue;
    }
    const d = q.date instanceof Date ? q.date : new Date(q.date);
    const dateStr = d.toISOString().split("T")[0];
    const volume = q.volume != null && !Number.isNaN(q.volume) ? Math.max(0, Math.round(q.volume)) : 0;
    rows.push({
      date: dateStr,
      open: Number(q.open),
      high: Number(q.high),
      low: Number(q.low),
      close: Number(q.close),
      volume,
    });
  }

  rows.sort((a, b) => a.date.localeCompare(b.date));
  return rows;
}
