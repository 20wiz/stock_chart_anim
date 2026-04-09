export type InstrumentKind = "kr-stock" | "kr-index" | "us-stock" | "us-index";

export interface InstrumentPreset {
  symbol: string;
  name: string;
  market: string;
  kind: InstrumentKind;
  exchange?: string;
  code: string;
}

export const INSTRUMENT_PRESETS: InstrumentPreset[] = [
  { symbol: "kr-index:KOSPI", name: "KOSPI", market: "KOSPI", kind: "kr-index", code: "0001" },
  { symbol: "kr-index:KOSDAQ", name: "KOSDAQ", market: "KOSDAQ", kind: "kr-index", code: "1001" },
  { symbol: "kr-stock:005930", name: "Samsung Electronics", market: "KOSPI", kind: "kr-stock", code: "005930" },
  { symbol: "kr-stock:000660", name: "SK hynix", market: "KOSPI", kind: "kr-stock", code: "000660" },
  { symbol: "kr-stock:035420", name: "NAVER", market: "KOSPI", kind: "kr-stock", code: "035420" },
  { symbol: "kr-stock:035720", name: "Kakao", market: "KOSPI", kind: "kr-stock", code: "035720" },
  {
    symbol: "us-index:NAS:IXIC",
    name: "NASDAQ Composite",
    market: "NASDAQ",
    kind: "us-index",
    exchange: "NAS",
    code: "IXIC",
  },
  {
    symbol: "us-stock:NAS:AAPL",
    name: "Apple",
    market: "NASDAQ",
    kind: "us-stock",
    exchange: "NAS",
    code: "AAPL",
  },
  {
    symbol: "us-stock:NAS:NVDA",
    name: "NVIDIA",
    market: "NASDAQ",
    kind: "us-stock",
    exchange: "NAS",
    code: "NVDA",
  },
  {
    symbol: "us-stock:NYS:TSLA",
    name: "Tesla",
    market: "NYSE",
    kind: "us-stock",
    exchange: "NYS",
    code: "TSLA",
  },
];

export function listInstrumentSummaries() {
  return INSTRUMENT_PRESETS.map(({ symbol, name, market }) => ({ symbol, name, market }));
}

export function resolveInstrument(symbol: string): InstrumentPreset | null {
  const direct = INSTRUMENT_PRESETS.find((item) => item.symbol === symbol);
  if (direct) {
    return direct;
  }

  if (/^\d{6}$/.test(symbol)) {
    return {
      symbol: `kr-stock:${symbol}`,
      name: symbol,
      market: "KOSPI",
      kind: "kr-stock",
      code: symbol,
    };
  }

  if (symbol === "KOSPI") {
    return resolveInstrument("kr-index:KOSPI");
  }

  if (symbol === "KOSDAQ") {
    return resolveInstrument("kr-index:KOSDAQ");
  }

  return null;
}

