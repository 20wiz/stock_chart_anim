import { logger } from "../lib/logger";
import { resolveInstrument, type InstrumentPreset } from "../lib/stock-universe";
import { KisClient, type KisResponse } from "./kis";

export interface Candle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Indicator {
  date: string;
  ma20: number | null;
  ma60: number | null;
  ma120: number | null;
  rsi: number | null;
}

interface SeriesResult {
  candles: Candle[];
  source: "kis" | "demo";
  instrument: InstrumentPreset;
}

const BASE_PRICE: Record<string, number> = {
  "kr-stock:005930": 72000,
  "kr-stock:000660": 185000,
  "kr-stock:035420": 190000,
  "kr-stock:035720": 47000,
  "kr-index:KOSPI": 2650,
  "kr-index:KOSDAQ": 860,
  "us-stock:NAS:AAPL": 185,
  "us-stock:NAS:NVDA": 120,
  "us-stock:NYS:TSLA": 210,
  "us-index:NAS:IXIC": 17800,
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function getWeekStart(isoDate: string) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  const day = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - day);
  return date.toISOString().slice(0, 10);
}

function parseNumber(value: unknown) {
  if (value == null) {
    return NaN;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : NaN;
  }
  const normalized = String(value).replaceAll(",", "").trim();
  if (!normalized || normalized === "-" || normalized === "null") {
    return NaN;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function parseDateLike(value: unknown) {
  if (value == null) {
    return null;
  }
  const raw = String(value).trim();
  if (!raw) {
    return null;
  }
  if (raw.includes("-")) {
    return raw.slice(0, 10);
  }
  if (/^\d{8}$/.test(raw)) {
    return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  }
  return raw;
}

function extractRows(payload: KisResponse): Record<string, unknown>[] {
  const candidates = [payload.output2, payload.output1, payload.output];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate as Record<string, unknown>[];
    }
    if (candidate && typeof candidate === "object") {
      return [candidate as Record<string, unknown>];
    }
  }
  return [];
}

function normalizeRow(row: Record<string, unknown>): Candle | null {
  const date =
    parseDateLike(
      row["stck_bsop_date"] ??
        row["xymd"] ??
        row["basdt"] ??
        row["trd_dd"] ??
        row["ovrs_dt"] ??
        row["date"],
    ) ?? null;

  if (!date) {
    return null;
  }

  const open = parseNumber(
    row["stck_oprc"] ?? row["bstp_nmix_oprc"] ?? row["ovrs_oprc"] ?? row["oprc"] ?? row["open"],
  );
  const high = parseNumber(
    row["stck_hgpr"] ?? row["bstp_nmix_hgpr"] ?? row["ovrs_hgpr"] ?? row["hgpr"] ?? row["high"],
  );
  const low = parseNumber(
    row["stck_lwpr"] ?? row["bstp_nmix_lwpr"] ?? row["ovrs_lwpr"] ?? row["lwpr"] ?? row["low"],
  );
  const close = parseNumber(
    row["stck_clpr"] ??
      row["bstp_nmix_prpr"] ??
      row["ovrs_prpr"] ??
      row["last"] ??
      row["prpr"] ??
      row["close"],
  );
  const volume = parseNumber(row["acml_vol"] ?? row["ovrs_vol"] ?? row["trqu"] ?? row["volume"]);

  const resolvedOpen = Number.isFinite(open) ? open : close;
  const resolvedHigh = Number.isFinite(high) ? high : close;
  const resolvedLow = Number.isFinite(low) ? low : close;
  const resolvedClose = Number.isFinite(close) ? close : resolvedOpen;

  if (
    !Number.isFinite(resolvedOpen) ||
    !Number.isFinite(resolvedHigh) ||
    !Number.isFinite(resolvedLow) ||
    !Number.isFinite(resolvedClose)
  ) {
    return null;
  }

  return {
    date,
    open: resolvedOpen,
    high: resolvedHigh,
    low: resolvedLow,
    close: resolvedClose,
    volume: Number.isFinite(volume) ? volume : 0,
  };
}

function normalizeRows(rows: Record<string, unknown>[]) {
  const map = new Map<string, Candle>();
  for (const row of rows) {
    const candle = normalizeRow(row);
    if (candle) {
      map.set(candle.date, candle);
    }
  }

  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function resampleCandles(candles: Candle[], timeframe: "D" | "W" | "M" | "Y") {
  if (timeframe === "D") {
    return candles;
  }

  const groups = new Map<string, Candle & { _firstDate: string; _lastDate: string }>();
  for (const candle of candles) {
    const key =
      timeframe === "W"
        ? getWeekStart(candle.date)
        : timeframe === "M"
          ? candle.date.slice(0, 7)
          : candle.date.slice(0, 4);
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        ...candle,
        _firstDate: candle.date,
        _lastDate: candle.date,
      });
      continue;
    }

    existing.high = Math.max(existing.high, candle.high);
    existing.low = Math.min(existing.low, candle.low);
    existing.close = candle.close;
    existing.volume += candle.volume;
    existing._lastDate = candle.date;
  }

  return [...groups.values()]
    .sort((a, b) => a._firstDate.localeCompare(b._firstDate))
    .map(({ _firstDate, _lastDate, ...candle }) => ({
      ...candle,
      date: _lastDate,
    }));
}

function calculateIndicatorSeries(candles: Candle[]): Indicator[] {
  const closes = candles.map((candle) => candle.close);

  const movingAverage = (period: number, index: number) => {
    if (index + 1 < period) {
      return null;
    }
    let total = 0;
    for (let i = index - period + 1; i <= index; i += 1) {
      total += closes[i];
    }
    return total / period;
  };

  const rsi = (index: number, period = 14) => {
    if (index < period) {
      return null;
    }
    let gains = 0;
    let losses = 0;
    for (let i = index - period + 1; i <= index; i += 1) {
      const diff = closes[i] - closes[i - 1];
      if (diff > 0) {
        gains += diff;
      } else {
        losses -= diff;
      }
    }
    if (losses === 0) {
      return 100;
    }
    const rs = gains / losses;
    return 100 - 100 / (1 + rs);
  };

  return candles.map((candle, index) => ({
    date: candle.date,
    ma20: movingAverage(20, index),
    ma60: movingAverage(60, index),
    ma120: movingAverage(120, index),
    rsi: rsi(index),
  }));
}

function seedFromSymbol(symbol: string) {
  let seed = 0;
  for (const char of symbol) {
    seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  }
  return seed || 1;
}

function createDemoCandles(instrument: InstrumentPreset, from: string, to: string): Candle[] {
  const candles: Candle[] = [];
  const basePrice = BASE_PRICE[instrument.symbol] ?? 100;
  let price = basePrice * 0.92;
  let seed = seedFromSymbol(instrument.symbol);

  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  let current = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (current <= end) {
    const day = current.getUTCDay();
    if (day !== 0 && day !== 6) {
      const drift = (random() - 0.5) * (instrument.kind.startsWith("us") ? 0.045 : 0.028);
      const open = price * (1 + (random() - 0.5) * 0.006);
      price = Math.max(1, price * (1 + drift));
      const close = price;
      const high = Math.max(open, close) * (1 + random() * 0.02);
      const low = Math.min(open, close) * (1 - random() * 0.02);
      const volumeBase = instrument.kind === "kr-index" ? 0 : basePrice > 1000 ? 1_500_000 : 25_000_000;
      const volume = Math.round(volumeBase * (0.5 + random()));
      candles.push({
        date: current.toISOString().slice(0, 10),
        open: Math.round(open * 10) / 10,
        high: Math.round(high * 10) / 10,
        low: Math.round(low * 10) / 10,
        close: Math.round(close * 10) / 10,
        volume,
      });
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return candles;
}

async function fetchPagedSeries(
  fetchPage: (to: string) => Promise<KisResponse>,
  from: string,
  to: string,
) {
  const collected: Record<string, unknown>[] = [];
  let cursor = to;
  let previousOldest = "";
  let guard = 0;

  while (guard < 60) {
    guard += 1;
    const payload = await fetchPage(cursor);
    const rows = extractRows(payload);
    if (!rows.length) {
      break;
    }

    collected.push(...rows);
    const oldest = parseDateLike(
      rows[rows.length - 1]["stck_bsop_date"] ??
        rows[rows.length - 1]["xymd"] ??
        rows[rows.length - 1]["date"],
    );
    if (!oldest || oldest <= from || oldest === previousOldest) {
      break;
    }

    previousOldest = oldest;
    cursor = addDays(oldest, -1).replaceAll("-", "");
  }

  return normalizeRows(collected);
}

function expandFromDate(from: string, timeframe: "D" | "W" | "M" | "Y") {
  const lookbackDays = timeframe === "D" ? 450 : timeframe === "W" ? 1500 : 4200;
  return addDays(from, -lookbackDays);
}

export class MarketDataService {
  constructor(private readonly kis: KisClient | null) {}

  private async loadDailyCandles(
    instrument: InstrumentPreset,
    from: string,
    to: string,
    adjusted: boolean,
  ): Promise<SeriesResult> {
    if (!this.kis) {
      return {
        candles: createDemoCandles(instrument, from, to),
        source: "demo",
        instrument,
      };
    }

    try {
      const dailyCandles = await fetchPagedSeries(
        async (cursor) => {
          if (instrument.kind === "kr-stock") {
            return this.kis!.getDomesticItemDaily({
              symbol: instrument.code,
              from: from.replaceAll("-", ""),
              to: cursor,
            });
          }

          if (instrument.kind === "kr-index") {
            return this.kis!.getDomesticIndexDaily({
              symbol: instrument.code,
              from: from.replaceAll("-", ""),
              to: cursor,
            });
          }

          if (instrument.kind === "us-index") {
            return this.kis!.getOverseasIndexDaily({
              exchange: instrument.exchange ?? "NAS",
              symbol: instrument.code,
              to: cursor,
              adjusted,
            });
          }

          return this.kis!.getOverseasDaily({
            exchange: instrument.exchange ?? "NAS",
            symbol: instrument.code,
            to: cursor,
            adjusted,
          });
        },
        from,
        to,
      );

      if (!dailyCandles.length) {
        throw new Error("KIS returned no candle rows");
      }

      return {
        candles: dailyCandles,
        source: "kis",
        instrument,
      };
    } catch (error) {
      logger.warn(
        { err: error, instrument: instrument.symbol },
        "KIS request failed, using demo fallback",
      );
      return {
        candles: createDemoCandles(instrument, from, to),
        source: "demo",
        instrument,
      };
    }
  }

  async getOhlcv(params: {
    symbol: string;
    from: string;
    to: string;
    timeframe: "D" | "W" | "M" | "Y";
    adjusted: boolean;
    limit?: number;
  }) {
    const instrument = resolveInstrument(params.symbol);
    if (!instrument) {
      throw new Error(`Unsupported symbol: ${params.symbol}`);
    }

    const daily = await this.loadDailyCandles(instrument, params.from, params.to, params.adjusted);
    const resampled = resampleCandles(daily.candles, params.timeframe);
    const finalCandles =
      typeof params.limit === "number" && params.limit > 0
        ? resampled.slice(-params.limit)
        : resampled;

    return {
      candles: finalCandles,
      source: daily.source,
      instrument: daily.instrument,
    };
  }

  async getIndicators(params: {
    symbol: string;
    from: string;
    to: string;
    timeframe: "D" | "W" | "M" | "Y";
    adjusted: boolean;
    limit?: number;
  }) {
    const instrument = resolveInstrument(params.symbol);
    if (!instrument) {
      throw new Error(`Unsupported symbol: ${params.symbol}`);
    }

    const extendedFrom = expandFromDate(params.from, params.timeframe);
    const daily = await this.loadDailyCandles(instrument, extendedFrom, params.to, params.adjusted);
    const resampled = resampleCandles(daily.candles, params.timeframe);
    const filtered = resampled.filter((candle) => candle.date >= params.from && candle.date <= params.to);
    const indicators = calculateIndicatorSeries(filtered);
    const finalIndicators =
      typeof params.limit === "number" && params.limit > 0
        ? indicators.slice(-params.limit)
        : indicators;

    return {
      indicators: finalIndicators,
      source: daily.source,
      instrument: daily.instrument,
    };
  }
}
