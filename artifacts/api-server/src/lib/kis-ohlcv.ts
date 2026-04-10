import { kisGetJson } from "./kis-http.js";
import type { OhlcvRow } from "./mock-candles.js";

const SLEEP_MS = 160;
const MAX_BACKTRACK = 60;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function ymdToIso(ymd: string): string {
  const s = ymd.replace(/\D/g, "");
  if (s.length !== 8) return ymd;
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

function num(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(String(v).replace(/,/g, "").trim());
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function throwIfKisError(data: Record<string, unknown>, ctx: string): void {
  const code = data.rt_cd ?? data.RT_CD;
  if (code != null && String(code) !== "0") {
    const msg = String(data.msg1 ?? data.MSG1 ?? data.msg_cd ?? "error");
    throw new Error(`${ctx}: ${msg}`);
  }
}

function rowFromDomesticItem(r: Record<string, unknown>): OhlcvRow | null {
  const ymd = String(r.stck_bsop_date ?? "").replace(/\D/g, "");
  if (ymd.length !== 8) return null;
  return {
    date: ymdToIso(ymd),
    open: num(r.stck_oprc),
    high: num(r.stck_hgpr),
    low: num(r.stck_lwpr),
    close: num(r.stck_clpr),
    volume: Math.max(0, Math.round(num(r.acml_vol))),
  };
}

function rowFromDomesticIndex(r: Record<string, unknown>): OhlcvRow | null {
  const ymd = String(r.stck_bsop_date ?? "").replace(/\D/g, "");
  if (ymd.length !== 8) return null;
  return {
    date: ymdToIso(ymd),
    open: num(r.bstp_nmix_oprc),
    high: num(r.bstp_nmix_hgpr),
    low: num(r.bstp_nmix_lwpr),
    close: num(r.bstp_nmix_prpr),
    volume: Math.max(0, Math.round(num(r.acml_vol))),
  };
}

function rowFromOverseasChart(r: Record<string, unknown>): OhlcvRow | null {
  const ymd = String(r.stck_bsop_date ?? "").replace(/\D/g, "");
  if (ymd.length !== 8) return null;
  return {
    date: ymdToIso(ymd),
    open: num(r.ovrs_nmix_oprc),
    high: num(r.ovrs_nmix_hgpr),
    low: num(r.ovrs_nmix_lwpr),
    close: num(r.ovrs_nmix_prpr),
    volume: Math.max(0, Math.round(num(r.acml_vol))),
  };
}

function rowFromOverseasDailyPrice(r: Record<string, unknown>): OhlcvRow | null {
  const ymd = String(r.xymd ?? "").replace(/\D/g, "");
  if (ymd.length !== 8) return null;
  return {
    date: ymdToIso(ymd),
    open: num(r.open),
    high: num(r.high),
    low: num(r.low),
    close: num(r.clos),
    volume: Math.max(0, Math.round(num(r.tvol))),
  };
}

function parseOutput2(
  data: Record<string, unknown>,
  mapRow: (r: Record<string, unknown>) => OhlcvRow | null,
): OhlcvRow[] {
  const o2 = data.output2;
  if (!Array.isArray(o2)) return [];
  const out: OhlcvRow[] = [];
  for (const raw of o2) {
    if (raw && typeof raw === "object") {
      const row = mapRow(raw as Record<string, unknown>);
      if (row) out.push(row);
    }
  }
  return out;
}

function dedupeSort(rows: OhlcvRow[]): OhlcvRow[] {
  const byDate = new Map<string, OhlcvRow>();
  for (const r of rows) {
    byDate.set(r.date, r);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function filterRange(
  rows: OhlcvRow[],
  fromDate: Date,
  toDate: Date,
): OhlcvRow[] {
  const from = fromDate.toISOString().split("T")[0];
  const to = toDate.toISOString().split("T")[0];
  return rows.filter((r) => r.date >= from && r.date <= to);
}

async function fetchDomesticStockChunks(
  iscd: string,
  fromDate: Date,
  toDate: Date,
): Promise<OhlcvRow[]> {
  const path = "/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice";
  const trId = "FHKST03010100";
  const all: OhlcvRow[] = [];
  let end = new Date(toDate);
  const startFloor = new Date(fromDate);
  startFloor.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);

  for (let guard = 0; guard < 80 && end >= startFloor; guard++) {
    const start = new Date(end);
    start.setDate(start.getDate() - 130);
    if (start < startFloor) start.setTime(startFloor.getTime());

    const { ok, data, status } = await kisGetJson(path, trId, {
      FID_COND_MRKT_DIV_CODE: "J",
      FID_INPUT_ISCD: iscd,
      FID_INPUT_DATE_1: toYmd(start),
      FID_INPUT_DATE_2: toYmd(end),
      FID_PERIOD_DIV_CODE: "D",
      FID_ORG_ADJ_PRC: "0",
    });

    if (!ok) {
      throw new Error(`KIS domestic item HTTP ${status}`);
    }
    throwIfKisError(data, "domestic_item");
    all.push(...parseOutput2(data, rowFromDomesticItem));

    end = new Date(start);
    end.setDate(end.getDate() - 1);
    await sleep(SLEEP_MS);
  }

  return filterRange(dedupeSort(all), fromDate, toDate);
}

async function fetchDomesticIndexPaged(
  indexIscd: string,
  fromDate: Date,
  toDate: Date,
): Promise<OhlcvRow[]> {
  const path = "/uapi/domestic-stock/v1/quotations/inquire-daily-indexchartprice";
  const trId = "FHKUP03500100";
  const all: OhlcvRow[] = [];
  let trCont = "";

  for (let depth = 0; depth < 25; depth++) {
    const { ok, data, status, trContOut } = await kisGetJson(path, trId, {
      FID_COND_MRKT_DIV_CODE: "U",
      FID_INPUT_ISCD: indexIscd,
      FID_INPUT_DATE_1: toYmd(fromDate),
      FID_INPUT_DATE_2: toYmd(toDate),
      FID_PERIOD_DIV_CODE: "D",
    }, trCont);

    if (!ok) throw new Error(`KIS domestic index HTTP ${status}`);
    throwIfKisError(data, "domestic_index");
    all.push(...parseOutput2(data, rowFromDomesticIndex));

    if (trContOut === "M" || trContOut === "F") {
      trCont = "N";
      await sleep(SLEEP_MS);
    } else {
      break;
    }
  }

  return filterRange(dedupeSort(all), fromDate, toDate);
}

async function fetchOverseasChartPaged(
  mrktDiv: string,
  iscd: string,
  fromDate: Date,
  toDate: Date,
): Promise<OhlcvRow[]> {
  const path = "/uapi/overseas-price/v1/quotations/inquire-daily-chartprice";
  const trId = "FHKST03030100";
  const all: OhlcvRow[] = [];
  let trCont = "";

  for (let depth = 0; depth < 25; depth++) {
    const { ok, data, status, trContOut } = await kisGetJson(path, trId, {
      FID_COND_MRKT_DIV_CODE: mrktDiv,
      FID_INPUT_ISCD: iscd,
      FID_INPUT_DATE_1: toYmd(fromDate),
      FID_INPUT_DATE_2: toYmd(toDate),
      FID_PERIOD_DIV_CODE: "D",
    }, trCont);

    if (!ok) throw new Error(`KIS overseas chart HTTP ${status}`);
    throwIfKisError(data, "overseas_chart");
    all.push(...parseOutput2(data, rowFromOverseasChart));

    if (trContOut === "M" || trContOut === "F") {
      trCont = "N";
      await sleep(SLEEP_MS);
    } else {
      break;
    }
  }

  return filterRange(dedupeSort(all), fromDate, toDate);
}

async function fetchOverseasNasdaqEquity(
  symb: string,
  fromDate: Date,
  toDate: Date,
): Promise<OhlcvRow[]> {
  const path = "/uapi/overseas-price/v1/quotations/dailyprice";
  const trId = "HHDFS76240000";
  const all: OhlcvRow[] = [];
  let bymd = toYmd(toDate);
  const fromIso = fromDate.toISOString().split("T")[0];

  for (let round = 0; round < MAX_BACKTRACK; round++) {
    let trCont = "";
    const chunk: OhlcvRow[] = [];

    for (let depth = 0; depth < 25; depth++) {
      const { ok, data, status, trContOut } = await kisGetJson(
        path,
        trId,
        {
          AUTH: "",
          EXCD: "NAS",
          SYMB: symb.toUpperCase(),
          GUBN: "0",
          BYMD: bymd,
          MODP: "0",
        },
        trCont,
      );

      if (!ok) throw new Error(`KIS overseas dailyprice HTTP ${status}`);
      throwIfKisError(data, "overseas_dailyprice");
      chunk.push(...parseOutput2(data, rowFromOverseasDailyPrice));

      if (trContOut === "M" || trContOut === "F") {
        trCont = "N";
        await sleep(SLEEP_MS);
      } else {
        break;
      }
    }

    if (chunk.length === 0) break;
    all.push(...chunk);

    const sorted = dedupeSort(all);
    const oldest = sorted[0]?.date;
    if (!oldest || oldest <= fromIso) break;

    const d = new Date(`${oldest}T12:00:00`);
    d.setDate(d.getDate() - 1);
    const nextYmd = toYmd(d);
    if (nextYmd >= bymd) break;
    bymd = nextYmd;
    await sleep(SLEEP_MS);
  }

  return filterRange(dedupeSort(all), fromDate, toDate);
}

const DOMESTIC_SIX = /^\d{6}$/;

/**
 * KIS 일봉 OHLCV. 심볼 규칙:
 * - 6자리 숫자: 국내 종목 (KRX)
 * - KOSPI: 국내 업종 지수 0001 (코스피 종합)
 * - NASDAQ: 해외 지수 코드 (기본 `.IXIC`, `KIS_NASDAQ_INDEX_ISCD`로 변경)
 * - 그 외 알파벳 티커: 나스닥 주식 `dailyprice` (EXCD NAS)
 */
export async function fetchKisDailyOhlcv(
  symbol: string,
  fromDate: Date,
  toDate: Date,
): Promise<OhlcvRow[]> {
  if (symbol === "KOSPI") {
    const idx =
      process.env.KIS_KOSPI_INDEX_ISCD?.trim() || "0001";
    return fetchDomesticIndexPaged(idx, fromDate, toDate);
  }

  if (symbol === "NASDAQ") {
    const ix =
      process.env.KIS_NASDAQ_INDEX_ISCD?.trim() || ".IXIC";
    return fetchOverseasChartPaged("N", ix, fromDate, toDate);
  }

  if (DOMESTIC_SIX.test(symbol)) {
    return fetchDomesticStockChunks(symbol, fromDate, toDate);
  }

  return fetchOverseasNasdaqEquity(symbol, fromDate, toDate);
}
