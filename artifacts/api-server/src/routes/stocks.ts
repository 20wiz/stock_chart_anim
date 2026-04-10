import { Router, type IRouter, type Request } from "express";
import {
  ListStocksResponse,
  GetOhlcvParams,
  GetOhlcvQueryParams,
  GetOhlcvResponse,
  GetIndicatorsParams,
  GetIndicatorsQueryParams,
  GetIndicatorsResponse,
} from "@workspace/api-zod";
import { calcMA, calcRSI } from "../lib/mock-candles.js";
import { resolveOhlcv, type MarketLog } from "../lib/resolve-ohlcv.js";

const router: IRouter = Router();

const STOCKS = [
  { symbol: "005930", name: "삼성전자", market: "KOSPI" },
  { symbol: "000660", name: "SK하이닉스", market: "KOSPI" },
  { symbol: "035420", name: "NAVER", market: "KOSPI" },
  { symbol: "035720", name: "카카오", market: "KOSPI" },
  { symbol: "051910", name: "LG화학", market: "KOSPI" },
  { symbol: "006400", name: "삼성SDI", market: "KOSPI" },
  { symbol: "207940", name: "삼성바이오로직스", market: "KOSPI" },
  { symbol: "068270", name: "셀트리온", market: "KOSPI" },
  { symbol: "005380", name: "현대차", market: "KOSPI" },
  { symbol: "000270", name: "기아", market: "KOSPI" },
  { symbol: "105560", name: "KB금융", market: "KOSPI" },
  { symbol: "055550", name: "신한지주", market: "KOSPI" },
  { symbol: "096770", name: "SK이노베이션", market: "KOSPI" },
  { symbol: "003550", name: "LG", market: "KOSPI" },
  { symbol: "034730", name: "SK", market: "KOSPI" },
  { symbol: "028260", name: "삼성물산", market: "KOSPI" },
  { symbol: "012330", name: "현대모비스", market: "KOSPI" },
  { symbol: "066570", name: "LG전자", market: "KOSPI" },
  { symbol: "017670", name: "SK텔레콤", market: "KOSPI" },
  { symbol: "030200", name: "KT", market: "KOSPI" },
  { symbol: "KOSPI", name: "KOSPI 지수", market: "INDEX" },
  { symbol: "NASDAQ", name: "NASDAQ 지수", market: "INDEX" },
  { symbol: "AAPL", name: "Apple", market: "NASDAQ" },
  { symbol: "MSFT", name: "Microsoft", market: "NASDAQ" },
  { symbol: "NVDA", name: "NVIDIA", market: "NASDAQ" },
  { symbol: "GOOGL", name: "Alphabet A", market: "NASDAQ" },
  { symbol: "AMZN", name: "Amazon", market: "NASDAQ" },
  { symbol: "META", name: "Meta", market: "NASDAQ" },
  { symbol: "TSLA", name: "Tesla", market: "NASDAQ" },
];

function reqMarketLog(req: Request): MarketLog {
  const r = req as Request & { log?: { warn: MarketLog["warn"] } };
  return r.log ?? { warn: (o) => console.warn("[market]", JSON.stringify(o)) };
}

router.get("/stocks", async (_req, res): Promise<void> => {
  res.json(ListStocksResponse.parse(STOCKS));
});

router.get("/stocks/:symbol/ohlcv", async (req, res): Promise<void> => {
  const paramsResult = GetOhlcvParams.safeParse(req.params);
  if (!paramsResult.success) {
    res.status(400).json({ error: paramsResult.error.message });
    return;
  }

  const queryResult = GetOhlcvQueryParams.safeParse(req.query);
  if (!queryResult.success) {
    res.status(400).json({ error: queryResult.error.message });
    return;
  }

  const { symbol } = paramsResult.data;
  const stock = STOCKS.find((s) => s.symbol === symbol);
  if (!stock) {
    res.status(404).json({ error: "Stock not found" });
    return;
  }

  const toDate = queryResult.data.to ? new Date(queryResult.data.to) : new Date();
  const defaultFrom = new Date(toDate);
  defaultFrom.setFullYear(defaultFrom.getFullYear() - 1);
  const fromDate = queryResult.data.from ? new Date(queryResult.data.from) : defaultFrom;

  let candles = await resolveOhlcv(symbol, fromDate, toDate, reqMarketLog(req));

  if (queryResult.data.limit && queryResult.data.limit > 0) {
    candles = candles.slice(-queryResult.data.limit);
  }

  res.json(GetOhlcvResponse.parse(candles));
});

router.get("/stocks/:symbol/indicators", async (req, res): Promise<void> => {
  const paramsResult = GetIndicatorsParams.safeParse(req.params);
  if (!paramsResult.success) {
    res.status(400).json({ error: paramsResult.error.message });
    return;
  }

  const queryResult = GetIndicatorsQueryParams.safeParse(req.query);
  if (!queryResult.success) {
    res.status(400).json({ error: queryResult.error.message });
    return;
  }

  const { symbol } = paramsResult.data;
  const stock = STOCKS.find((s) => s.symbol === symbol);
  if (!stock) {
    res.status(404).json({ error: "Stock not found" });
    return;
  }

  const toDate = queryResult.data.to ? new Date(queryResult.data.to) : new Date();
  const extendedFrom = new Date(toDate);
  extendedFrom.setFullYear(extendedFrom.getFullYear() - 2);
  const fromDate = queryResult.data.from ? new Date(queryResult.data.from) : extendedFrom;

  const allCandles = await resolveOhlcv(symbol, extendedFrom, toDate, reqMarketLog(req));
  const closes = allCandles.map((c) => c.close);

  const indicators = allCandles.map((candle, i) => ({
    date: candle.date,
    ma20: calcMA(closes, 20, i),
    ma60: calcMA(closes, 60, i),
    ma120: calcMA(closes, 120, i),
    rsi: calcRSI(closes, 14, i),
  }));

  const fromStr = fromDate.toISOString().split("T")[0];
  const toStr = toDate.toISOString().split("T")[0];
  let filtered = indicators.filter((ind) => ind.date >= fromStr && ind.date <= toStr);

  if (queryResult.data.limit && queryResult.data.limit > 0) {
    filtered = filtered.slice(-queryResult.data.limit);
  }

  res.json(GetIndicatorsResponse.parse(filtered));
});

export default router;
