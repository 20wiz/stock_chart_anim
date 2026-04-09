import { useEffect, useRef } from "react";
import { createChart, ColorType, type IChartApi, type ISeriesApi, type Time } from "lightweight-charts";
import type { IndicatorPoint, OhlcvCandle } from "@/lib/kis-api";

interface StockChartProps {
  candles: OhlcvCandle[];
  indicators: IndicatorPoint[];
  chartType: "candles" | "line";
  showMa20: boolean;
  showMa60: boolean;
  showMa120: boolean;
  pricePrecision: number;
}

export function KisStockChart({
  candles,
  indicators,
  chartType,
  showMa20,
  showMa60,
  showMa120,
  pricePrecision,
}: StockChartProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const priceRef = useRef<HTMLDivElement>(null);
  const volumeRef = useRef<HTMLDivElement>(null);
  const priceChartRef = useRef<IChartApi | null>(null);
  const volumeChartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<{
    candle: ISeriesApi<"Candlestick"> | null;
    line: ISeriesApi<"Line"> | null;
    ma20: ISeriesApi<"Line"> | null;
    ma60: ISeriesApi<"Line"> | null;
    ma120: ISeriesApi<"Line"> | null;
    volume: ISeriesApi<"Histogram"> | null;
  }>({
    candle: null,
    line: null,
    ma20: null,
    ma60: null,
    ma120: null,
    volume: null,
  });

  useEffect(() => {
    if (!priceRef.current || !volumeRef.current || candles.length === 0) {
      return undefined;
    }

    const upColor = "#ef4444";
    const downColor = "#3b82f6";

    const priceChart = createChart(priceRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#8b9bb5",
        fontFamily: "JetBrains Mono, monospace",
        fontSize: 12,
      },
      grid: {
        vertLines: { color: "rgba(148, 163, 184, 0.08)" },
        horzLines: { color: "rgba(148, 163, 184, 0.08)" },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: "rgba(148, 163, 184, 0.4)", width: 1, style: 1 },
        horzLine: { color: "rgba(148, 163, 184, 0.4)", width: 1, style: 1 },
      },
      rightPriceScale: {
        borderColor: "rgba(148, 163, 184, 0.16)",
        scaleMargins: { top: 0.15, bottom: 0.15 },
      },
      timeScale: {
        borderColor: "rgba(148, 163, 184, 0.16)",
        timeVisible: false,
        borderVisible: false,
      },
    });

    const volumeChart = createChart(volumeRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#8b9bb5",
        fontFamily: "JetBrains Mono, monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(148, 163, 184, 0.08)" },
        horzLines: { color: "rgba(148, 163, 184, 0.08)" },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: "rgba(148, 163, 184, 0.4)", width: 1, style: 1 },
        horzLine: { color: "rgba(148, 163, 184, 0.4)", width: 1, style: 1 },
      },
      rightPriceScale: {
        borderColor: "rgba(148, 163, 184, 0.16)",
      },
      timeScale: {
        borderColor: "rgba(148, 163, 184, 0.16)",
        visible: false,
        borderVisible: false,
      },
    });

    priceChartRef.current = priceChart;
    volumeChartRef.current = volumeChart;

    const candlesData = candles.map((candle) => ({
      time: candle.date as Time,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    }));

    const closeLineData = candles.map((candle) => ({
      time: candle.date as Time,
      value: candle.close,
    }));

    const volumeData = candles.map((candle) => ({
      time: candle.date as Time,
      value: candle.volume,
      color: candle.close >= candle.open ? "rgba(239, 68, 68, 0.65)" : "rgba(59, 130, 246, 0.65)",
    }));

    if (chartType === "candles") {
      const candleSeries = priceChart.addCandlestickSeries({
        upColor,
        downColor,
        borderVisible: false,
        wickUpColor: upColor,
        wickDownColor: downColor,
        priceFormat: {
          type: "price",
          precision: pricePrecision,
          minMove: pricePrecision === 0 ? 1 : 0.01,
        },
      });
      candleSeries.setData(candlesData);
      seriesRef.current.candle = candleSeries;
    } else {
      const lineSeries = priceChart.addLineSeries({
        color: "#a7f3d0",
        lineWidth: 2,
        crosshairMarkerVisible: false,
        priceLineVisible: false,
        priceFormat: {
          type: "price",
          precision: pricePrecision,
          minMove: pricePrecision === 0 ? 1 : 0.01,
        },
      });
      lineSeries.setData(closeLineData);
      seriesRef.current.line = lineSeries;
    }

    const ma20Series = priceChart.addLineSeries({
      color: "#38bdf8",
      lineWidth: 2,
      crosshairMarkerVisible: false,
      priceLineVisible: false,
    });
    ma20Series.setData(
      indicators
        .filter((item) => item.ma20 != null)
        .map((item) => ({ time: item.date as Time, value: item.ma20 as number })),
    );
    seriesRef.current.ma20 = ma20Series;

    const ma60Series = priceChart.addLineSeries({
      color: "#f59e0b",
      lineWidth: 2,
      crosshairMarkerVisible: false,
      priceLineVisible: false,
    });
    ma60Series.setData(
      indicators
        .filter((item) => item.ma60 != null)
        .map((item) => ({ time: item.date as Time, value: item.ma60 as number })),
    );
    seriesRef.current.ma60 = ma60Series;

    const ma120Series = priceChart.addLineSeries({
      color: "#c084fc",
      lineWidth: 2,
      crosshairMarkerVisible: false,
      priceLineVisible: false,
    });
    ma120Series.setData(
      indicators
        .filter((item) => item.ma120 != null)
        .map((item) => ({ time: item.date as Time, value: item.ma120 as number })),
    );
    seriesRef.current.ma120 = ma120Series;

    const volumeSeries = volumeChart.addHistogramSeries({
      priceFormat: { type: "volume" },
      color: "rgba(148, 163, 184, 0.65)",
    });
    volumeSeries.setData(volumeData);
    seriesRef.current.volume = volumeSeries;

    const syncRange = (range: unknown) => {
      if (!range) {
        return;
      }
      volumeChart.timeScale().setVisibleLogicalRange(range as Parameters<
        ReturnType<IChartApi["timeScale"]>["setVisibleLogicalRange"]
      >[0]);
    };

    priceChart.timeScale().subscribeVisibleLogicalRangeChange(syncRange);
    priceChart.timeScale().fitContent();
    volumeChart.timeScale().fitContent();

    const resize = () => {
      const width = outerRef.current?.clientWidth ?? 0;
      const priceHeight = priceRef.current?.clientHeight ?? 0;
      const volumeHeight = volumeRef.current?.clientHeight ?? 0;
      priceChart.applyOptions({ width, height: Math.max(priceHeight, 1) });
      volumeChart.applyOptions({ width, height: Math.max(volumeHeight, 1) });
    };

    resize();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    if (ro && outerRef.current) {
      ro.observe(outerRef.current);
    }
    window.addEventListener("resize", resize);

    return () => {
      window.removeEventListener("resize", resize);
      ro?.disconnect();
      priceChart.remove();
      volumeChart.remove();
      priceChartRef.current = null;
      volumeChartRef.current = null;
      seriesRef.current = {
        candle: null,
        line: null,
        ma20: null,
        ma60: null,
        ma120: null,
        volume: null,
      };
    };
  }, [candles, indicators, chartType, pricePrecision]);

  useEffect(() => {
    const visible = {
      ma20: showMa20,
      ma60: showMa60,
      ma120: showMa120,
    };
    seriesRef.current.ma20?.applyOptions({ visible: visible.ma20 });
    seriesRef.current.ma60?.applyOptions({ visible: visible.ma60 });
    seriesRef.current.ma120?.applyOptions({ visible: visible.ma120 });
  }, [showMa20, showMa60, showMa120]);

  return (
    <div ref={outerRef} className="flex h-full min-h-[540px] w-full flex-col gap-0">
      <div ref={priceRef} className="min-h-0 flex-[3.1]" />
      <div
        ref={volumeRef}
        className="min-h-[132px] shrink-0 border-t border-white/10"
        style={{ flex: "1 1 24%" }}
      />
    </div>
  );
}
