import { useState, useMemo } from "react";
import { format, subMonths, subYears } from "date-fns";
import { 
  useListStocks, 
  useGetOhlcv, 
  useGetIndicators,
  getGetOhlcvQueryKey,
  getGetIndicatorsQueryKey,
} from "@workspace/api-client-react";
import { KospiChart, RsiChart } from "@/components/kospi-chart";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Toggle } from "@/components/ui/toggle";
import { Skeleton } from "@/components/ui/skeleton";

type DateRange = "3M" | "6M" | "1Y" | "2Y" | "3Y";

export default function Home() {
  const [symbol, setSymbol] = useState("005930"); // Default: Samsung Electronics
  const [dateRange, setDateRange] = useState<DateRange>("1Y");
  
  const [showMa20, setShowMa20] = useState(true);
  const [showMa60, setShowMa60] = useState(true);
  const [showMa120, setShowMa120] = useState(true);

  const { data: stocks, isLoading: isLoadingStocks } = useListStocks();

  const to = useMemo(() => format(new Date(), "yyyy-MM-dd"), []);
  const from = useMemo(() => {
    const now = new Date();
    switch (dateRange) {
      case "3M": return format(subMonths(now, 3), "yyyy-MM-dd");
      case "6M": return format(subMonths(now, 6), "yyyy-MM-dd");
      case "1Y": return format(subYears(now, 1), "yyyy-MM-dd");
      case "2Y": return format(subYears(now, 2), "yyyy-MM-dd");
      case "3Y": return format(subYears(now, 3), "yyyy-MM-dd");
    }
  }, [dateRange]);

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

  const currentStock = stocks?.find(s => s.symbol === symbol);
  
  // Calculate current price and changes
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

  return (
    <div className="flex flex-col h-screen w-full bg-background overflow-hidden p-4 gap-4">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border border-border p-4 rounded-md shrink-0">
        <div className="flex items-center gap-6">
          <div className="w-[300px]">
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
          </div>
          
          <div className="flex flex-col">
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-mono font-bold tracking-tight text-foreground">
                {latestCandle ? latestCandle.close.toLocaleString() : "---"}
              </span>
              {latestCandle && (
                <span className={`text-sm font-mono font-medium ${isUp ? 'text-[var(--up)]' : isDown ? 'text-[var(--down)]' : 'text-muted-foreground'}`}>
                  {change > 0 ? '+' : ''}{change.toLocaleString()} ({change > 0 ? '+' : ''}{changePercent.toFixed(2)}%)
                </span>
              )}
            </div>
            <div className="text-xs text-muted-foreground font-mono">
              {currentStock?.market || "KOSPI"} • {latestCandle ? latestCandle.date : "---"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex gap-2">
            <Toggle 
              pressed={showMa20} 
              onPressedChange={setShowMa20} 
              variant="outline" 
              size="sm"
              className="font-mono text-xs data-[state=on]:bg-blue-500/20 data-[state=on]:text-blue-400"
            >
              MA20
            </Toggle>
            <Toggle 
              pressed={showMa60} 
              onPressedChange={setShowMa60} 
              variant="outline" 
              size="sm"
              className="font-mono text-xs data-[state=on]:bg-orange-500/20 data-[state=on]:text-orange-400"
            >
              MA60
            </Toggle>
            <Toggle 
              pressed={showMa120} 
              onPressedChange={setShowMa120} 
              variant="outline" 
              size="sm"
              className="font-mono text-xs data-[state=on]:bg-purple-500/20 data-[state=on]:text-purple-400"
            >
              MA120
            </Toggle>
          </div>

          <div className="h-6 w-px bg-border hidden md:block" />

          <ToggleGroup type="single" value={dateRange} onValueChange={(v) => v && setDateRange(v as DateRange)} className="bg-input/50 rounded-md border border-border p-0.5">
            {["3M", "6M", "1Y", "2Y", "3Y"].map(range => (
              <ToggleGroupItem 
                key={range} 
                value={range} 
                className="text-xs font-mono h-7 px-3 data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm transition-all"
              >
                {range}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </header>

      {/* Main Chart Area */}
      <div className="flex-1 flex flex-col gap-4 min-h-0">
        <div className="flex-[3] bg-card border border-border rounded-md overflow-hidden relative">
          {(isLoadingOhlcv || isLoadingIndicators) && (
            <div className="absolute inset-0 flex items-center justify-center bg-card/80 backdrop-blur-sm z-10">
              <span className="text-muted-foreground font-mono animate-pulse">Loading Data...</span>
            </div>
          )}
          {ohlcvData && indicatorsData && ohlcvData.length > 0 && (
            <KospiChart 
              data={ohlcvData} 
              indicators={indicatorsData} 
              showMa20={showMa20}
              showMa60={showMa60}
              showMa120={showMa120}
            />
          )}
        </div>
        
        <div className="flex-1 bg-card border border-border rounded-md overflow-hidden relative">
          {(isLoadingIndicators) && (
            <div className="absolute inset-0 flex items-center justify-center bg-card/80 backdrop-blur-sm z-10">
              <span className="text-muted-foreground font-mono animate-pulse">Loading RSI...</span>
            </div>
          )}
          {indicatorsData && indicatorsData.length > 0 && (
            <RsiChart indicators={indicatorsData} />
          )}
        </div>
      </div>
    </div>
  );
}
