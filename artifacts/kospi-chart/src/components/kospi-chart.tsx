import { useEffect, useRef } from "react";
import { createChart, ColorType, IChartApi, ISeriesApi, Time } from "lightweight-charts";
import type { OhlcvCandle, Indicator } from "@workspace/api-client-react";

interface KospiChartProps {
  data: OhlcvCandle[];
  indicators: Indicator[];
  showMa20: boolean;
  showMa60: boolean;
  showMa120: boolean;
  /** `null`이면 모든 시리즈를 즉시 표시. 1~5는 순차 그리기 단계(캔들, MA20, MA60, MA120, 거래량). */
  sequentialStep: number | null;
}

function applyMainSeriesVisibility(
  series: {
    candle: ISeriesApi<"Candlestick"> | null;
    ma20: ISeriesApi<"Line"> | null;
    ma60: ISeriesApi<"Line"> | null;
    ma120: ISeriesApi<"Line"> | null;
  },
  sequentialStep: number | null,
  showMa20: boolean,
  showMa60: boolean,
  showMa120: boolean,
) {
  const full = sequentialStep === null;
  const step = sequentialStep ?? 6;

  if (series.candle) {
    series.candle.applyOptions({ visible: full || step >= 1 });
  }
  if (series.ma20) {
    series.ma20.applyOptions({ visible: (full || step >= 2) && showMa20 });
  }
  if (series.ma60) {
    series.ma60.applyOptions({ visible: (full || step >= 3) && showMa60 });
  }
  if (series.ma120) {
    series.ma120.applyOptions({ visible: (full || step >= 4) && showMa120 });
  }
}

export function KospiChart({
  data,
  indicators,
  showMa20,
  showMa60,
  showMa120,
  sequentialStep,
}: KospiChartProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const candleElRef = useRef<HTMLDivElement>(null);
  const volumeElRef = useRef<HTMLDivElement>(null);

  const seriesRef = useRef<{
    candle: ISeriesApi<"Candlestick"> | null;
    volume: ISeriesApi<"Histogram"> | null;
    ma20: ISeriesApi<"Line"> | null;
    ma60: ISeriesApi<"Line"> | null;
    ma120: ISeriesApi<"Line"> | null;
  }>({
    candle: null,
    volume: null,
    ma20: null,
    ma60: null,
    ma120: null,
  });

  const upColor = "#f05565";
  const downColor = "#4a8ef2";

  const sequentialStepRef = useRef(sequentialStep);
  sequentialStepRef.current = sequentialStep;
  const showMaRef = useRef({ showMa20, showMa60, showMa120 });
  showMaRef.current = { showMa20, showMa60, showMa120 };

  useEffect(() => {
    if (!candleElRef.current || !volumeElRef.current || data.length === 0) return;

    const candleChart = createChart(candleElRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#999999",
        fontSize: 12,
        fontFamily: "monospace",
      },
      grid: {
        vertLines: { color: "#1e2230" },
        horzLines: { color: "#1e2230" },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: "#3a4060", width: 1, style: 1 },
        horzLine: { color: "#3a4060", width: 1, style: 1 },
      },
      rightPriceScale: {
        borderColor: "#1e2230",
        autoScale: true,
      },
      timeScale: {
        borderColor: "#1e2230",
        timeVisible: false,
      },
    });

    const volumeChart = createChart(volumeElRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#999999",
        fontSize: 11,
        fontFamily: "monospace",
      },
      grid: {
        vertLines: { color: "#1e2230" },
        horzLines: { color: "#1e2230" },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: "#3a4060", width: 1, style: 1 },
        horzLine: { color: "#3a4060", width: 1, style: 1 },
      },
      rightPriceScale: {
        borderColor: "#1e2230",
      },
      timeScale: {
        borderColor: "#1e2230",
        timeVisible: false,
        visible: false,
        borderVisible: false,
      },
    });

    let syncing = false;
    candleChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      if (range === null || syncing) return;
      syncing = true;
      volumeChart.timeScale().setVisibleLogicalRange(range);
      syncing = false;
    });

    const candleData = data.map((d) => ({
      time: d.date as Time,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
    }));

    const volumeData = data.map((d) => ({
      time: d.date as Time,
      value: d.volume,
      color: d.close >= d.open ? upColor : downColor,
    }));

    const candleSeries = candleChart.addCandlestickSeries({
      upColor,
      downColor,
      borderVisible: false,
      wickUpColor: upColor,
      wickDownColor: downColor,
      priceFormat: {
        type: "price",
        precision: 0,
        minMove: 1,
      },
    });
    candleSeries.setData(candleData);
    seriesRef.current.candle = candleSeries;

    const volumeSeries = volumeChart.addHistogramSeries({
      color: "#26a69a",
      priceFormat: { type: "volume" },
    });
    volumeSeries.setData(volumeData);
    seriesRef.current.volume = volumeSeries;

    const ma20Data = indicators
      .map((d) => ({ time: d.date as Time, value: d.ma20 }))
      .filter((d) => d.value !== null) as { time: Time; value: number }[];
    const ma60Data = indicators
      .map((d) => ({ time: d.date as Time, value: d.ma60 }))
      .filter((d) => d.value !== null) as { time: Time; value: number }[];
    const ma120Data = indicators
      .map((d) => ({ time: d.date as Time, value: d.ma120 }))
      .filter((d) => d.value !== null) as { time: Time; value: number }[];

    const ma20Series = candleChart.addLineSeries({
      color: "#38bdf8",
      lineWidth: 2,
      crosshairMarkerVisible: false,
    });
    if (ma20Data.length) ma20Series.setData(ma20Data);
    seriesRef.current.ma20 = ma20Series;

    const ma60Series = candleChart.addLineSeries({
      color: "#fb923c",
      lineWidth: 2,
      crosshairMarkerVisible: false,
    });
    if (ma60Data.length) ma60Series.setData(ma60Data);
    seriesRef.current.ma60 = ma60Series;

    const ma120Series = candleChart.addLineSeries({
      color: "#c084fc",
      lineWidth: 2,
      crosshairMarkerVisible: false,
    });
    if (ma120Data.length) ma120Series.setData(ma120Data);
    seriesRef.current.ma120 = ma120Series;

    const { showMa20: m20, showMa60: m60, showMa120: m120 } = showMaRef.current;
    applyMainSeriesVisibility(seriesRef.current, sequentialStepRef.current, m20, m60, m120);

    const fullInit = sequentialStepRef.current === null;
    const stepInit = sequentialStepRef.current ?? 6;
    const showVolInit = fullInit || stepInit >= 5;
    if (seriesRef.current.volume) {
      seriesRef.current.volume.applyOptions({ visible: showVolInit });
    }

    candleChart.timeScale().fitContent();
    volumeChart.timeScale().fitContent();
    const alignRange = candleChart.timeScale().getVisibleLogicalRange();
    if (alignRange) {
      volumeChart.timeScale().setVisibleLogicalRange(alignRange);
    }

    const resize = () => {
      const w = outerRef.current?.clientWidth ?? 0;
      const candleH = candleElRef.current?.clientHeight ?? 0;
      const volumeH = volumeElRef.current?.clientHeight ?? 0;
      candleChart.applyOptions({ width: w, height: Math.max(candleH, 1) });
      volumeChart.applyOptions({ width: w, height: Math.max(volumeH, 1) });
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
      candleChart.remove();
      volumeChart.remove();
      seriesRef.current = {
        candle: null,
        volume: null,
        ma20: null,
        ma60: null,
        ma120: null,
      };
    };
  }, [data, indicators]);

  useEffect(() => {
    applyMainSeriesVisibility(seriesRef.current, sequentialStep, showMa20, showMa60, showMa120);

    const full = sequentialStep === null;
    const step = sequentialStep ?? 6;
    const showVol = full || step >= 5;
    if (seriesRef.current.volume) {
      seriesRef.current.volume.applyOptions({ visible: showVol });
    }
  }, [sequentialStep, showMa20, showMa60, showMa120]);

  return (
    <div ref={outerRef} className="flex h-full w-full min-h-0 flex-col gap-0">
      <div ref={candleElRef} className="min-h-0 flex-[3]" />
      <div
        ref={volumeElRef}
        className="min-h-[72px] shrink-0 border-t border-[#1e2230]"
        style={{ flex: "1 1 22%" }}
      />
    </div>
  );
}

interface RsiChartProps {
  indicators: Indicator[];
  sequentialStep: number | null;
}

export function RsiChart({ indicators, sequentialStep }: RsiChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const sequentialStepRef = useRef(sequentialStep);
  sequentialStepRef.current = sequentialStep;
  const rsiSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const overboughtRef = useRef<ISeriesApi<"Line"> | null>(null);
  const oversoldRef = useRef<ISeriesApi<"Line"> | null>(null);

  useEffect(() => {
    if (!containerRef.current || indicators.length === 0) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#999999",
        fontSize: 12,
        fontFamily: "monospace",
      },
      grid: {
        vertLines: { color: "#1e2230" },
        horzLines: { color: "#1e2230" },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: "#3a4060", width: 1, style: 1 },
        horzLine: { color: "#3a4060", width: 1, style: 1 },
      },
      rightPriceScale: {
        borderColor: "#1e2230",
      },
      timeScale: {
        borderColor: "#1e2230",
        timeVisible: true,
      },
    });

    chartRef.current = chart;

    const rsiSeries = chart.addLineSeries({
      color: "#c084fc",
      lineWidth: 2,
    });

    const overboughtLine = chart.addLineSeries({
      color: "#666680",
      lineWidth: 1,
      lineStyle: 2,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
    });

    const oversoldLine = chart.addLineSeries({
      color: "#666680",
      lineWidth: 1,
      lineStyle: 2,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
    });

    rsiSeriesRef.current = rsiSeries;
    overboughtRef.current = overboughtLine;
    oversoldRef.current = oversoldLine;

    const rsiData = indicators
      .map((d) => ({ time: d.date as Time, value: d.rsi }))
      .filter((d) => d.value !== null) as { time: Time; value: number }[];

    if (rsiData.length) {
      rsiSeries.setData(rsiData);

      const firstTime = rsiData[0].time;
      const lastTime = rsiData[rsiData.length - 1].time;
      overboughtLine.setData([
        { time: firstTime, value: 70 },
        { time: lastTime, value: 70 },
      ]);
      oversoldLine.setData([
        { time: firstTime, value: 30 },
        { time: lastTime, value: 30 },
      ]);
    }

    const showRsi =
      sequentialStepRef.current === null || sequentialStepRef.current >= 6;
    rsiSeries.applyOptions({ visible: showRsi });
    overboughtLine.applyOptions({ visible: showRsi });
    oversoldLine.applyOptions({ visible: showRsi });

    chart.timeScale().fitContent();

    const handleResize = () => {
      if (containerRef.current) {
        chart.applyOptions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    window.addEventListener("resize", handleResize);
    handleResize();

    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
      chartRef.current = null;
      rsiSeriesRef.current = null;
      overboughtRef.current = null;
      oversoldRef.current = null;
    };
  }, [indicators]);

  useEffect(() => {
    const showRsi = sequentialStep === null || sequentialStep >= 6;
    rsiSeriesRef.current?.applyOptions({ visible: showRsi });
    overboughtRef.current?.applyOptions({ visible: showRsi });
    oversoldRef.current?.applyOptions({ visible: showRsi });
  }, [sequentialStep]);

  return <div ref={containerRef} className="h-full w-full" />;
}
