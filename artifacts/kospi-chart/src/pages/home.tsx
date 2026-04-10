import { useState, useMemo, useEffect, useRef } from "react";
import { format, subMonths, subYears } from "date-fns";
import { motion, AnimatePresence, animate } from "framer-motion";
import { 
  useListStocks, 
  useGetOhlcv, 
  useGetIndicators,
  getGetOhlcvQueryKey,
  getGetIndicatorsQueryKey,
} from "@workspace/api-client-react";
import { KospiChart, RsiChart } from "@/components/kospi-chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Toggle } from "@/components/ui/toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocalYmdKey } from "@/hooks/use-local-ymd-key";

type DateRange = "3M" | "6M" | "1Y" | "2Y" | "3Y";

/** 종목이 바뀔 때만 100부터 현재가까지 카운트업; 같은 종목에서 기간만 바꾸면 즉시 갱신 */
function CountUpPrice({ value, symbol }: { value: number | null; symbol: string }) {
  const [display, setDisplay] = useState(100);
  const prevSymbolRef = useRef<string | null>(null);

  useEffect(() => {
    if (value == null) {
      setDisplay(100);
      return;
    }
    const isSymbolChange = prevSymbolRef.current !== symbol;
    prevSymbolRef.current = symbol;
    if (isSymbolChange) {
      setDisplay(100);
      const ctrl = animate(100, value, {
        duration: 1.15,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (v) => setDisplay(Math.round(v)),
      });
      return () => ctrl.stop();
    }
    setDisplay(Math.round(value));
    return undefined;
  }, [symbol, value]);

  if (value == null) {
    return <>---</>;
  }
  return <>{display.toLocaleString()}</>;
}

export default function Home() {
  const [symbol, setSymbol] = useState("005930");
  const [dateRange, setDateRange] = useState<DateRange>("1Y");
  const [showMa20, setShowMa20] = useState(true);
  const [showMa60, setShowMa60] = useState(true);
  const [showMa120, setShowMa120] = useState(true);
  const [sequentialDraw, setSequentialDraw] = useState(false);
  const [sequentialStep, setSequentialStep] = useState<number | null>(null);
  const prevSymbol = useRef(symbol);
  const [chartKey, setChartKey] = useState(0);

  const { data: stocks, isLoading: isLoadingStocks } = useListStocks();

  const todayYmd = useLocalYmdKey();
  const { from, to } = useMemo(() => {
    const anchor = new Date(`${todayYmd}T12:00:00`);
    const toStr = todayYmd;
    let fromStr: string;
    switch (dateRange) {
      case "3M":
        fromStr = format(subMonths(anchor, 3), "yyyy-MM-dd");
        break;
      case "6M":
        fromStr = format(subMonths(anchor, 6), "yyyy-MM-dd");
        break;
      case "1Y":
        fromStr = format(subYears(anchor, 1), "yyyy-MM-dd");
        break;
      case "2Y":
        fromStr = format(subYears(anchor, 2), "yyyy-MM-dd");
        break;
      case "3Y":
        fromStr = format(subYears(anchor, 3), "yyyy-MM-dd");
        break;
    }
    return { from: fromStr, to: toStr };
  }, [dateRange, todayYmd]);

  const ohlcvParams = useMemo(() => ({ from, to, limit: 1000 }), [from, to]);
  const indicatorsParams = useMemo(() => ({ from, to, limit: 1000 }), [from, to]);

  const { data: ohlcvData, isLoading: isLoadingOhlcv } = useGetOhlcv(
    symbol,
    ohlcvParams,
    { query: { enabled: !!symbol, queryKey: getGetOhlcvQueryKey(symbol, ohlcvParams) } }
  );

  const { data: indicatorsData, isLoading: isLoadingIndicators } = useGetIndicators(
    symbol,
    indicatorsParams,
    { query: { enabled: !!symbol, queryKey: getGetIndicatorsQueryKey(symbol, indicatorsParams) } }
  );

  useEffect(() => {
    if (prevSymbol.current !== symbol) {
      prevSymbol.current = symbol;
      setChartKey(k => k + 1);
    }
  }, [symbol]);

  useEffect(() => {
    if (!sequentialDraw) {
      setSequentialStep(null);
      return;
    }
    if (!ohlcvData?.length || !indicatorsData?.length) {
      return;
    }

    setSequentialStep(1);
    let step = 1;
    const id = window.setInterval(() => {
      step += 1;
      if (step > 6) {
        window.clearInterval(id);
        setSequentialStep(6);
        return;
      }
      setSequentialStep(step);
    }, 300);

    return () => window.clearInterval(id);
  }, [sequentialDraw, symbol, dateRange, ohlcvData, indicatorsData]);

  const currentStock = stocks?.find(s => s.symbol === symbol);
  const latestCandle = ohlcvData && ohlcvData.length > 0 ? ohlcvData[ohlcvData.length - 1] : null;
  const previousCandle = ohlcvData && ohlcvData.length > 1 ? ohlcvData[ohlcvData.length - 2] : null;

  let change = 0;
  let changePercent = 0;
  if (latestCandle && previousCandle) {
    change = latestCandle.close - previousCandle.close;
    changePercent = (change / previousCandle.close) * 100;
  }

  const isUp = change > 0;
  const isDown = change < 0;

  const containerVariants = {
    hidden: {},
    visible: { transition: { staggerChildren: 0.08 } },
  };

  const slideDown = {
    hidden: { opacity: 0, y: -20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: "easeOut" as const } },
  };

  const slideUp = {
    hidden: { opacity: 0, y: 24 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" as const } },
  };

  return (
    <motion.div
      className="flex flex-col h-screen w-full bg-background overflow-hidden p-4 gap-4"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Header */}
      <motion.header
        variants={slideDown}
        className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border border-border p-4 rounded-md shrink-0"
      >
        <div className="flex items-center gap-6">
          <motion.div
            className="w-[300px]"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15, duration: 0.4, ease: "easeOut" }}
          >
            {isLoadingStocks ? (
              <Skeleton className="h-10 w-full" />
            ) : (
              <Select value={symbol} onValueChange={setSymbol}>
                <SelectTrigger className="w-full bg-input/50 font-mono border-border">
                  <SelectValue placeholder="Select Stock" />
                </SelectTrigger>
                <SelectContent>
                  {stocks?.map(stock => (
                    <SelectItem key={stock.symbol} value={stock.symbol} className="font-mono">
                      <span className="text-muted-foreground mr-2">{stock.symbol}</span>
                      {stock.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </motion.div>

          <div className="flex flex-col">
            <div className="flex items-baseline gap-3">
              <AnimatePresence mode="wait">
                <motion.span
                  key={`price-${symbol}`}
                  className="text-2xl font-mono font-bold tracking-tight text-foreground"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                >
                  {latestCandle ? (
                    <CountUpPrice value={latestCandle.close} symbol={symbol} />
                  ) : (
                    "---"
                  )}
                </motion.span>
              </AnimatePresence>

              <AnimatePresence mode="wait">
                {latestCandle && (
                  <motion.span
                    key={`change-${symbol}`}
                    className={`text-sm font-mono font-medium ${isUp ? 'text-[var(--up)]' : isDown ? 'text-[var(--down)]' : 'text-muted-foreground'}`}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 8 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                  >
                    {change > 0 ? '+' : ''}{change.toLocaleString()} ({change > 0 ? '+' : ''}{changePercent.toFixed(2)}%)
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={`meta-${symbol}`}
                className="text-xs text-muted-foreground font-mono"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                {currentStock?.market || "KOSPI"} • {latestCandle ? latestCandle.date : "---"}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex gap-2">
            {[
              { label: "MA20", value: showMa20, setter: setShowMa20, activeClass: "data-[state=on]:bg-sky-500/20 data-[state=on]:text-sky-400 data-[state=on]:border-sky-500/40" },
              { label: "MA60", value: showMa60, setter: setShowMa60, activeClass: "data-[state=on]:bg-orange-500/20 data-[state=on]:text-orange-400 data-[state=on]:border-orange-500/40" },
              { label: "MA120", value: showMa120, setter: setShowMa120, activeClass: "data-[state=on]:bg-purple-500/20 data-[state=on]:text-purple-400 data-[state=on]:border-purple-500/40" },
            ].map(({ label, value, setter, activeClass }, i) => (
              <motion.div
                key={label}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 + i * 0.06, type: "spring", stiffness: 300, damping: 20 }}
                whileTap={{ scale: 0.88 }}
              >
                <Toggle
                  pressed={value}
                  onPressedChange={setter}
                  variant="outline"
                  size="sm"
                  className={`font-mono text-xs transition-all duration-150 ${activeClass}`}
                >
                  {label}
                </Toggle>
              </motion.div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.38, type: "spring", stiffness: 300, damping: 20 }}
            whileTap={{ scale: 0.88 }}
          >
            <Toggle
              pressed={sequentialDraw}
              onPressedChange={setSequentialDraw}
              variant="outline"
              size="sm"
              className="font-mono text-xs transition-all duration-150 data-[state=on]:bg-emerald-500/15 data-[state=on]:text-emerald-400 data-[state=on]:border-emerald-500/35"
              title="캔들, 이동평균, 거래량, RSI를 0.3초 간격으로 순서대로 표시"
            >
              순차 그리기
            </Toggle>
          </motion.div>

          <div className="h-6 w-px bg-border hidden md:block" />

          <motion.div
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.4, ease: "easeOut" }}
          >
            <ToggleGroup
              type="single"
              value={dateRange}
              onValueChange={(v) => v && setDateRange(v as DateRange)}
              className="bg-input/50 rounded-md border border-border p-0.5"
            >
              {["3M", "6M", "1Y", "2Y", "3Y"].map(range => (
                <ToggleGroupItem
                  key={range}
                  value={range}
                  className="text-xs font-mono h-7 px-3 data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm transition-all duration-150"
                >
                  {range}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </motion.div>
        </div>
      </motion.header>

      {/* Main Chart Area */}
      <div className="flex-1 flex flex-col gap-4 min-h-0">
        <motion.div
          variants={slideUp}
          className="flex-[3] bg-card border border-border rounded-md overflow-hidden relative"
        >
          <AnimatePresence>
            {(isLoadingOhlcv || isLoadingIndicators) && (
              <motion.div
                key="loading-main"
                className="absolute inset-0 flex items-center justify-center bg-card/80 backdrop-blur-sm z-10"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <motion.span
                  className="text-muted-foreground font-mono text-sm"
                  animate={{ opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                >
                  Loading Data...
                </motion.span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {ohlcvData && indicatorsData && ohlcvData.length > 0 && (
              <motion.div
                key={`chart-${chartKey}-${dateRange}`}
                className="w-full h-full"
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.01 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
              >
                <KospiChart
                  data={ohlcvData}
                  indicators={indicatorsData}
                  showMa20={showMa20}
                  showMa60={showMa60}
                  showMa120={showMa120}
                  sequentialStep={sequentialStep}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <motion.div
          variants={slideUp}
          className="flex-1 bg-card border border-border rounded-md overflow-hidden relative"
          style={{ originY: 1 }}
        >
          <AnimatePresence>
            {isLoadingIndicators && (
              <motion.div
                key="loading-rsi"
                className="absolute inset-0 flex items-center justify-center bg-card/80 backdrop-blur-sm z-10"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <motion.span
                  className="text-muted-foreground font-mono text-sm"
                  animate={{ opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                >
                  Loading RSI...
                </motion.span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {indicatorsData && indicatorsData.length > 0 && (
              <motion.div
                key={`rsi-${chartKey}-${dateRange}`}
                className="w-full h-full"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3, ease: "easeOut", delay: 0.05 }}
              >
                <RsiChart indicators={indicatorsData} sequentialStep={sequentialStep} />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </motion.div>
  );
}
