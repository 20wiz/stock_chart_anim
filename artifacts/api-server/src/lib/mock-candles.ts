/** 합성 OHLCV (오프라인 / Yahoo 실패 시 폴백) */

export const STOCK_BASE_PRICES: Record<string, number> = {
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
  AAPL: 230,
  MSFT: 420,
  NVDA: 130,
  GOOGL: 175,
  AMZN: 200,
  META: 600,
  TSLA: 250,
};

export type OhlcvRow = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export function generateOhlcvData(symbol: string, fromDate: Date, toDate: Date): OhlcvRow[] {
  const basePrice = STOCK_BASE_PRICES[symbol] ?? 50000;
  const candles: OhlcvRow[] = [];

  let seed = symbol.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) & 0xffffffff;
    return (seed >>> 0) / 0xffffffff;
  };

  let price = basePrice * (0.85 + rng() * 0.3);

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

export function calcMA(closes: number[], period: number, idx: number): number | null {
  if (idx < period - 1) return null;
  const slice = closes.slice(idx - period + 1, idx + 1);
  return slice.reduce((a, b) => a + b, 0) / period;
}

export function calcRSI(closes: number[], period: number, idx: number): number | null {
  if (idx < period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = idx - period + 1; i <= idx; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}
