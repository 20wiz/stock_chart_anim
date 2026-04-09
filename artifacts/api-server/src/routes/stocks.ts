import { Router, type IRouter } from "express";
import {
  ListStocksResponse,
  GetOhlcvParams,
  GetOhlcvQueryParams,
  GetOhlcvResponse,
  GetIndicatorsParams,
  GetIndicatorsQueryParams,
  GetIndicatorsResponse,
} from "@workspace/api-zod";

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
];

const STOCK_BASE_PRICES: Record<string, number> = {
  "005930": 71000,
  "000660": 185000,
  "035420": 210000,
  "035720": 52000,
  "051910": 380000,
  "006400": 350000,
  "207940": 830000,
  "068270": 178000,
  "005380": 215000,
  "000270": 110000,
  "105560": 78000,
  "055550": 45000,
  "096770": 215000,
  "003550": 90000,
  "034730": 172000,
  "028260": 140000,
  "012330": 255000,
  "066570": 118000,
  "017670": 52000,
  "030200": 38000,
  KOSPI: 2650,
  NASDAQ: 17800,
};

function generateOhlcvData(
  symbol: string,
  fromDate: Date,
  toDate: Date,
): { date: string; open: number; high: number; low: number; close: number; volume: number }[] {
  const basePrice = STOCK_BASE_PRICES[symbol] ?? 50000;
  const candles: { date: string; open: number; high: number; low: number; close: number; volume: number }[] = [];

  let seed = symbol.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) & 0xffffffff;
    return (seed >>> 0) / 0xffffffff;
  };

  const totalDays = Math.floor((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24));
  let price = basePrice * (0.85 + rng() * 0.30);

  const current = new Date(fromDate);
  while (current <= toDate) {
    const dow = current.getDay();
    if (dow !== 0 && dow !== 6) {
      const dailyChange = (rng() - 0.48) * 0.035;
      const volatility = 0.015 + rng() * 0.015;

      const open = price * (1 + (rng() - 0.5) * 0.005);
      price = price * (1 + dailyChange);
      const close = price;
      const high = Math.max(open, close) * (1 + rng() * volatility);
      const low = Math.min(open, close) * (1 - rng() * volatility);
      const baseVolume = basePrice < 50000 ? 15000000 : basePrice < 200000 ? 3000000 : 500000;
      const volume = Math.floor(baseVolume * (0.5 + rng() * 1.5));

      candles.push({
        date: current.toISOString().split("T")[0],
        open: Math.round(open / 10) * 10,
        high: Math.round(high / 10) * 10,
        low: Math.round(low / 10) * 10,
        close: Math.round(close / 10) * 10,
        volume,
      });
    }
    current.setDate(current.getDate() + 1);
  }

  return candles;
}

function calcMA(closes: number[], period: number, idx: number): number | null {
  if (idx < period - 1) return null;
  const slice = closes.slice(idx - period + 1, idx + 1);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function calcRSI(closes: number[], period: number, idx: number): number | null {
  if (idx < period) return null;
  let gains = 0, losses = 0;
  for (let i = idx - period + 1; i <= idx; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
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

  let candles = generateOhlcvData(symbol, fromDate, toDate);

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

  const allCandles = generateOhlcvData(symbol, extendedFrom, toDate);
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
