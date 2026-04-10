import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { format, subMonths, subYears } from "date-fns";
import { useQuery } from "@tanstack/react-query";
import {
  buildQuery,
  fetchJson,
  type IndicatorPoint,
  type OhlcvCandle,
  type StockPreset,
} from "@/lib/kis-api";
import { KisStockChart } from "@/components/kis-stock-chart";
import { useLocalYmdKey } from "@/hooks/use-local-ymd-key";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ChevronRight, LineChart, CandlestickChart, Gauge, Waves, BarChart3 } from "lucide-react";

type RangePreset = "3M" | "6M" | "1Y" | "2Y" | "CUSTOM";
type Timeframe = "D" | "W" | "M" | "Y";
type ChartType = "candles" | "line";

function formatNumber(value: number, digits = 0) {
  return value.toLocaleString("ko-KR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function animatedValue(value: number | null, digits: number) {
  if (value == null) {
    return "---";
  }
  return formatNumber(value, digits);
}

function getRangeFromPreset(preset: RangePreset, now = new Date()) {
  switch (preset) {
    case "3M":
      return format(subMonths(now, 3), "yyyy-MM-dd");
    case "6M":
      return format(subMonths(now, 6), "yyyy-MM-dd");
    case "1Y":
      return format(subYears(now, 1), "yyyy-MM-dd");
    case "2Y":
      return format(subYears(now, 2), "yyyy-MM-dd");
    case "CUSTOM":
      return format(subMonths(now, 6), "yyyy-MM-dd");
  }
}

function CountUp({ value, digits = 0 }: { value: number | null; digits?: number }) {
  const [display, setDisplay] = useState<number | null>(value);

  useEffect(() => {
    if (value == null) {
      setDisplay(null);
      return;
    }
    const start = display ?? value;
    const duration = 400;
    const started = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const next = start + (value - start) * progress;
      setDisplay(next);
      if (progress < 1) {
        raf = window.requestAnimationFrame(tick);
      }
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [value]);

  return <>{animatedValue(display, digits)}</>;
}

export default function KisHome() {
  const todayYmd = useLocalYmdKey();
  const [symbol, setSymbol] = useState("kr-index:KOSPI");
  const [rangePreset, setRangePreset] = useState<RangePreset>("6M");
  const [customFrom, setCustomFrom] = useState(() => getRangeFromPreset("6M"));
  const [customTo, setCustomTo] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [timeframe, setTimeframe] = useState<Timeframe>("D");
  const [chartType, setChartType] = useState<ChartType>("candles");
  const [adjusted, setAdjusted] = useState(true);
  const [showMa20, setShowMa20] = useState(true);
  const [showMa60, setShowMa60] = useState(true);
  const [showMa120, setShowMa120] = useState(true);

  const instrumentsQuery = useQuery({
    queryKey: ["kis-instruments"],
    queryFn: () => fetchJson<StockPreset[]>("/stocks").then((result) => result.data),
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!instrumentsQuery.data?.length) {
      return;
    }
    if (!instrumentsQuery.data.some((item) => item.symbol === symbol)) {
      setSymbol(instrumentsQuery.data[0].symbol);
    }
  }, [instrumentsQuery.data, symbol]);

  useEffect(() => {
    if (rangePreset !== "CUSTOM") {
      const anchor = new Date(`${todayYmd}T12:00:00`);
      setCustomFrom(getRangeFromPreset(rangePreset, anchor));
      setCustomTo(todayYmd);
    }
  }, [rangePreset, todayYmd]);

  const rangeAnchor = new Date(`${todayYmd}T12:00:00`);
  const from =
    rangePreset === "CUSTOM" ? customFrom : getRangeFromPreset(rangePreset, rangeAnchor);
  const to = rangePreset === "CUSTOM" ? customTo : todayYmd;
  const priceDigits = symbol.startsWith("kr-stock:") ? 0 : 2;

  const ohlcvQuery = useQuery({
    queryKey: ["kis-ohlcv", symbol, from, to, timeframe, adjusted],
    queryFn: () => {
      const query = buildQuery({
        from,
        to,
        timeframe,
        adjusted,
        limit: timeframe === "D" ? 220 : timeframe === "W" ? 160 : 120,
      });
      return fetchJson<OhlcvCandle[]>(`/stocks/${encodeURIComponent(symbol)}/ohlcv${query}`);
    },
    enabled: Boolean(symbol),
    staleTime: 30_000,
  });

  const indicatorsQuery = useQuery({
    queryKey: ["kis-indicators", symbol, from, to, timeframe, adjusted],
    queryFn: () => {
      const query = buildQuery({
        from,
        to,
        timeframe,
        adjusted,
        limit: timeframe === "D" ? 220 : timeframe === "W" ? 160 : 120,
      });
      return fetchJson<IndicatorPoint[]>(`/stocks/${encodeURIComponent(symbol)}/indicators${query}`);
    },
    enabled: Boolean(symbol),
    staleTime: 30_000,
  });

  const candles = ohlcvQuery.data?.data ?? [];
  const indicators = indicatorsQuery.data?.data ?? [];
  const selected = instrumentsQuery.data?.find((item) => item.symbol === symbol);
  const latest = candles.at(-1) ?? null;
  const previous = candles.length > 1 ? candles[candles.length - 2] : null;
  const change = latest && previous ? latest.close - previous.close : null;
  const changePct = latest && previous ? (change! / previous.close) * 100 : null;
  const source = ohlcvQuery.data?.source ?? indicatorsQuery.data?.source ?? "demo";

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#050816] text-slate-100">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.15),_transparent_35%),radial-gradient(circle_at_top_right,_rgba(244,114,182,0.12),_transparent_32%),linear-gradient(180deg,_rgba(15,23,42,0.72),_rgba(5,8,22,1))]" />
      <div className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(rgba(148,163,184,0.14)_1px,transparent_1px),linear-gradient(90deg,rgba(148,163,184,0.14)_1px,transparent_1px)] [background-size:42px_42px]" />

      <main className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-5 px-4 py-5 md:px-6 lg:px-8">
        <motion.section
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="rounded-[28px] border border-white/10 bg-white/5 px-5 py-4 shadow-2xl shadow-cyan-950/20 backdrop-blur-xl md:px-6"
        >
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="border border-cyan-400/20 bg-cyan-400/10 text-cyan-200">KIS Live Chart</Badge>
                <Badge className="border border-white/10 bg-white/5 text-slate-300">{source === "kis" ? "KIS" : "DEMO"}</Badge>
                <Badge className="border border-white/10 bg-white/5 text-slate-300">{selected?.market ?? "MARKET"}</Badge>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight md:text-4xl">
                KOSPI / NASDAQ 차트
              </h1>
              <p className="max-w-3xl text-sm leading-6 text-slate-300">
                국내주식, 국내지수, 해외주식을 같은 화면에서 조회하고, 일/주/월/년 단위로 다시 그립니다.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
                <div className="text-xs uppercase tracking-[0.25em] text-slate-400">Close</div>
                <div className="mt-1 text-2xl font-semibold">
                  <CountUp value={latest?.close ?? null} digits={priceDigits} />
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
                <div className="text-xs uppercase tracking-[0.25em] text-slate-400">Change</div>
                <div className={`mt-1 text-2xl font-semibold ${change == null ? "text-slate-200" : change >= 0 ? "text-rose-400" : "text-sky-400"}`}>
                  {change == null ? "---" : `${change >= 0 ? "+" : ""}${animatedValue(change, priceDigits)} (${changePct?.toFixed(2)}%)`}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
                <div className="text-xs uppercase tracking-[0.25em] text-slate-400">Volume</div>
                <div className="mt-1 text-2xl font-semibold">
                  <CountUp value={latest?.volume ?? null} digits={0} />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-3 xl:grid-cols-[1.35fr_0.85fr]">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <div className="space-y-2">
                <div className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Instrument</div>
                <Select value={symbol} onValueChange={setSymbol}>
                  <SelectTrigger className="h-11 border-white/10 bg-black/20 text-left text-sm text-slate-100">
                    <SelectValue placeholder="Select instrument" />
                  </SelectTrigger>
                  <SelectContent>
                    {instrumentsQuery.data?.map((item) => (
                      <SelectItem key={item.symbol} value={item.symbol}>
                        <span className="mr-2 text-slate-400">{item.market}</span>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Timeframe</div>
                <ToggleGroup
                  type="single"
                  value={timeframe}
                  onValueChange={(next) => next && setTimeframe(next as Timeframe)}
                  className="rounded-xl border border-white/10 bg-black/20 p-1"
                >
                  {(["D", "W", "M", "Y"] as Timeframe[]).map((item) => (
                    <ToggleGroupItem
                      key={item}
                      value={item}
                      className="h-9 flex-1 border-0 text-xs font-semibold text-slate-300 data-[state=on]:bg-white/10 data-[state=on]:text-white"
                    >
                      {item}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Chart</div>
                <ToggleGroup
                  type="single"
                  value={chartType}
                  onValueChange={(next) => next && setChartType(next as ChartType)}
                  className="rounded-xl border border-white/10 bg-black/20 p-1"
                >
                  <ToggleGroupItem
                    value="candles"
                    className="h-9 flex-1 border-0 text-xs font-semibold text-slate-300 data-[state=on]:bg-white/10 data-[state=on]:text-white"
                  >
                    Candles
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="line"
                    className="h-9 flex-1 border-0 text-xs font-semibold text-slate-300 data-[state=on]:bg-white/10 data-[state=on]:text-white"
                  >
                    Line
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">Pricing</div>
                <Toggle
                  pressed={adjusted}
                  onPressedChange={setAdjusted}
                  variant="outline"
                  size="sm"
                  className="h-11 w-full justify-start border-white/10 bg-black/20 text-xs font-semibold text-slate-200 data-[state=on]:border-cyan-400/30 data-[state=on]:bg-cyan-400/10 data-[state=on]:text-cyan-100"
                >
                  Adjusted prices
                </Toggle>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs font-medium uppercase tracking-[0.2em] text-slate-400">
                  Date range
                </div>
                <div className="flex flex-wrap gap-2">
                  {(["3M", "6M", "1Y", "2Y", "CUSTOM"] as RangePreset[]).map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      variant={rangePreset === preset ? "default" : "outline"}
                      size="sm"
                      onClick={() => setRangePreset(preset)}
                      className="h-8 rounded-full border-white/10 text-xs"
                    >
                      {preset}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  disabled={rangePreset !== "CUSTOM"}
                  className="h-11 border-white/10 bg-black/20 text-slate-100"
                />
                <Input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  disabled={rangePreset !== "CUSTOM"}
                  className="h-11 border-white/10 bg-black/20 text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Toggle
              pressed={showMa20}
              onPressedChange={setShowMa20}
              variant="outline"
              size="sm"
              className="border-white/10 bg-black/20 text-xs font-semibold text-slate-200 data-[state=on]:border-sky-400/30 data-[state=on]:bg-sky-400/10 data-[state=on]:text-sky-200"
            >
              MA 20
            </Toggle>
            <Toggle
              pressed={showMa60}
              onPressedChange={setShowMa60}
              variant="outline"
              size="sm"
              className="border-white/10 bg-black/20 text-xs font-semibold text-slate-200 data-[state=on]:border-amber-400/30 data-[state=on]:bg-amber-400/10 data-[state=on]:text-amber-200"
            >
              MA 60
            </Toggle>
            <Toggle
              pressed={showMa120}
              onPressedChange={setShowMa120}
              variant="outline"
              size="sm"
              className="border-white/10 bg-black/20 text-xs font-semibold text-slate-200 data-[state=on]:border-violet-400/30 data-[state=on]:bg-violet-400/10 data-[state=on]:text-violet-200"
            >
              MA 120
            </Toggle>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.08 }}
          className="relative min-h-[720px] overflow-hidden rounded-[28px] border border-white/10 bg-[#08101f]/90 shadow-2xl shadow-cyan-950/20 backdrop-blur-xl"
        >
          <AnimatePresence>
            {(ohlcvQuery.isLoading || indicatorsQuery.isLoading) && (
              <motion.div
                className="absolute inset-0 z-10 flex items-center justify-center bg-[#08101f]/80 backdrop-blur-md"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <div className="flex flex-col items-center gap-3 text-center">
                  <Waves className="h-6 w-6 animate-pulse text-cyan-300" />
                  <span className="text-sm text-slate-300">Loading chart data...</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {ohlcvQuery.error || indicatorsQuery.error ? (
              <motion.div
                key="error"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex h-full min-h-[720px] items-center justify-center p-8 text-center"
              >
                <div className="max-w-xl space-y-4">
                  <div className="text-lg font-semibold text-white">차트 데이터를 불러오지 못했습니다.</div>
                  <div className="text-sm text-slate-400">
                    {String(ohlcvQuery.error ?? indicatorsQuery.error)}
                  </div>
                  <div className="text-xs text-slate-500">
                    KIS 자격증명이 없으면 서버가 데모 데이터로 자동 전환됩니다. 그래도 실패하면 백엔드 상태를 확인하세요.
                  </div>
                </div>
              </motion.div>
            ) : candles.length > 0 && indicators.length > 0 ? (
              <motion.div
                key={`${symbol}-${from}-${to}-${timeframe}-${chartType}`}
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.01 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="h-full w-full"
              >
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
                  <div className="flex items-center gap-2 text-sm text-slate-300">
                    <BarChart3 className="h-4 w-4 text-cyan-300" />
                    <span>{selected?.name ?? symbol}</span>
                    <ChevronRight className="h-4 w-4 text-slate-500" />
                    <span className="text-slate-400">{from} - {to}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Gauge className="h-4 w-4" />
                    <span>{timeframe}</span>
                    <span>•</span>
                    <span>{chartType}</span>
                  </div>
                </div>
                <KisStockChart
                  candles={candles}
                  indicators={indicators}
                  chartType={chartType}
                  showMa20={showMa20}
                  showMa60={showMa60}
                  showMa120={showMa120}
                  pricePrecision={priceDigits}
                />
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex h-full min-h-[720px] items-center justify-center p-8"
              >
                <div className="space-y-4 text-center text-slate-300">
                  <CandlestickChart className="mx-auto h-8 w-8 text-cyan-300" />
                  <div className="text-lg font-semibold text-white">차트가 비어 있습니다.</div>
                  <div className="text-sm text-slate-400">종목을 바꾸거나 기간을 넓혀 보세요.</div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        <section className="grid gap-3 md:grid-cols-3">
          {[
            { label: "Open", value: latest?.open ?? null },
            { label: "High", value: latest?.high ?? null },
            { label: "Low", value: latest?.low ?? null },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur-xl"
            >
              <div className="text-xs uppercase tracking-[0.24em] text-slate-400">{item.label}</div>
              <div className="mt-1 text-lg font-semibold text-white">
                {item.value == null ? "---" : formatNumber(item.value, priceDigits)}
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}

