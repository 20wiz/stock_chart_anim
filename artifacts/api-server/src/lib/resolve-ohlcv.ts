import { generateOhlcvData, type OhlcvRow } from "./mock-candles.js";
import { fetchYahooDailyOhlcv } from "./yahoo-ohlcv.js";

export type MarketLog = {
  warn: (obj: Record<string, unknown>) => void;
};

function useMockOnly(): boolean {
  return process.env.USE_MOCK_MARKET_DATA === "true" || process.env.USE_MOCK_MARKET_DATA === "1";
}

/**
 * `USE_MOCK_MARKET_DATA`가 아니면 Yahoo Finance 일봉을 사용하고,
 * 빈 응답·오류 시 합성 데이터로 폴백합니다.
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
