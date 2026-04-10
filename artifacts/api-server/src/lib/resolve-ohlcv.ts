import { kisConfigured } from "./kis-auth.js";
import { fetchKisDailyOhlcv } from "./kis-ohlcv.js";
import { generateOhlcvData, type OhlcvRow } from "./mock-candles.js";
import { fetchYahooDailyOhlcv } from "./yahoo-ohlcv.js";

export type MarketLog = {
  warn: (obj: Record<string, unknown>) => void;
};

function useMockOnly(): boolean {
  return process.env.USE_MOCK_MARKET_DATA === "true" || process.env.USE_MOCK_MARKET_DATA === "1";
}

function useKisFirst(): boolean {
  if (useMockOnly()) return false;
  if (
    process.env.USE_KIS_MARKET_DATA === "false" ||
    process.env.USE_KIS_MARKET_DATA === "0"
  ) {
    return false;
  }
  return kisConfigured();
}

/**
 * 1) `USE_MOCK_MARKET_DATA`면 합성만.
 * 2) KIS 앱키가 있고 비활성화되지 않았으면 한국투자 일봉 우선.
 * 3) 실패·빈 응답 시 Yahoo 일봉, 그다음 합성.
 */
export async function resolveOhlcv(
  symbol: string,
  fromDate: Date,
  toDate: Date,
  log: MarketLog,
): Promise<OhlcvRow[]> {
  if (useMockOnly()) {
    return generateOhlcvData(symbol, fromDate, toDate);
  }

  if (useKisFirst()) {
    try {
      const kisRows = await fetchKisDailyOhlcv(symbol, fromDate, toDate);
      if (kisRows.length > 0) {
        return kisRows;
      }
      log.warn({
        msg: "market_data_kis_empty_fallback_yahoo",
        symbol,
        from: fromDate.toISOString().split("T")[0],
        to: toDate.toISOString().split("T")[0],
      });
    } catch (err) {
      log.warn({
        msg: "market_data_kis_error_fallback_yahoo",
        symbol,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  try {
    const live = await fetchYahooDailyOhlcv(symbol, fromDate, toDate);
    if (live.length === 0) {
      log.warn({
        msg: "market_data_empty_fallback_mock",
        symbol,
        from: fromDate.toISOString().split("T")[0],
        to: toDate.toISOString().split("T")[0],
      });
      return generateOhlcvData(symbol, fromDate, toDate);
    }
    return live;
  } catch (err) {
    log.warn({
      msg: "market_data_yahoo_error_fallback_mock",
      symbol,
      error: err instanceof Error ? err.message : String(err),
    });
    return generateOhlcvData(symbol, fromDate, toDate);
  }
}
