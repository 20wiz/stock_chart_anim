import { useEffect, useRef } from "react";
import { createChart, ColorType, IChartApi, ISeriesApi, Time } from "lightweight-charts";
import type { OhlcvCandle, Indicator } from "@workspace/api-client-react";

interface KospiChartProps {
  data: OhlcvCandle[];
  indicators: Indicator[];
  showMa20: boolean;
  showMa60: boolean;
  showMa120: boolean;
}

export function KospiChart({ data, indicators, showMa20, showMa60, showMa120 }: KospiChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  
  const seriesRef = useRef<{
    candle: ISeriesApi<"Candlestick"> | null;
    volume: ISeriesApi<"Histogram"> | null;
    ma20: ISeriesApi<"Line"> | null;
    ma60: ISeriesApi<"Line"> | null;
    ma120: ISeriesApi<"Line"> | null;
    rsi: ISeriesApi<"Line"> | null;
  }>({
    candle: null,
    volume: null,
    ma20: null,
    ma60: null,
    ma120: null,
    rsi: null,
  });

  // Korean stock market colors (hex format required by lightweight-charts)
  const upColor = "#f05565";
  const downColor = "#4a8ef2";
  
  useEffect(() => {
    if (!chartContainerRef.current || data.length === 0) return;

    // Create main chart
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#999999',
        fontSize: 12,
        fontFamily: 'monospace',
      },
      grid: {
        vertLines: { color: '#1e2230' },
        horzLines: { color: '#1e2230' },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: '#3a4060', width: 1, style: 1 },
        horzLine: { color: '#3a4060', width: 1, style: 1 },
      },
      rightPriceScale: {
        borderColor: '#1e2230',
        autoScale: true,
      },
      timeScale: {
        borderColor: '#1e2230',
        timeVisible: false,
      },
    });

    chartRef.current = chart;

    // Map data
    const candleData = data.map(d => ({
      time: d.date as Time,
      open: d.open,
      high: d.high,
      low: d.low,
      close: d.close,
    }));

    const volumeData = data.map(d => ({
      time: d.date as Time,
      value: d.volume,
      color: d.close >= d.open ? upColor : downColor,
    }));

    // Add Candlestick Series
    const candleSeries = chart.addCandlestickSeries({
      upColor: upColor,
      downColor: downColor,
      borderVisible: false,
      wickUpColor: upColor,
      wickDownColor: downColor,
      priceFormat: {
        type: 'price',
        precision: 0,
        minMove: 1,
      },
    });
    candleSeries.setData(candleData);
    seriesRef.current.candle = candleSeries;

    // Add Volume Series
    const volumeSeries = chart.addHistogramSeries({
      color: '#26a69a',
      priceFormat: {
        type: 'volume',
      },
      priceScaleId: '', // set as an overlay
    });
    chart.priceScale('').applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
    });
    volumeSeries.setData(volumeData);
    seriesRef.current.volume = volumeSeries;

    // MAs
    const ma20Data = indicators.map(d => ({ time: d.date as Time, value: d.ma20 })).filter(d => d.value !== null) as any;
    const ma60Data = indicators.map(d => ({ time: d.date as Time, value: d.ma60 })).filter(d => d.value !== null) as any;
    const ma120Data = indicators.map(d => ({ time: d.date as Time, value: d.ma120 })).filter(d => d.value !== null) as any;

    const ma20Series = chart.addLineSeries({ color: '#38bdf8', lineWidth: 2, crosshairMarkerVisible: false });
    if (ma20Data.length) ma20Series.setData(ma20Data);
    seriesRef.current.ma20 = ma20Series;

    const ma60Series = chart.addLineSeries({ color: '#fb923c', lineWidth: 2, crosshairMarkerVisible: false });
    if (ma60Data.length) ma60Series.setData(ma60Data);
    seriesRef.current.ma60 = ma60Series;

    const ma120Series = chart.addLineSeries({ color: '#c084fc', lineWidth: 2, crosshairMarkerVisible: false });
    if (ma120Data.length) ma120Series.setData(ma120Data);
    seriesRef.current.ma120 = ma120Series;

    // Fit content
    chart.timeScale().fitContent();

    // Resize handler
    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth, height: chartContainerRef.current.clientHeight });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [data, indicators]);

  // Update MA visibility
  useEffect(() => {
    if (seriesRef.current.ma20) {
      seriesRef.current.ma20.applyOptions({ visible: showMa20 });
    }
    if (seriesRef.current.ma60) {
      seriesRef.current.ma60.applyOptions({ visible: showMa60 });
    }
    if (seriesRef.current.ma120) {
      seriesRef.current.ma120.applyOptions({ visible: showMa120 });
    }
  }, [showMa20, showMa60, showMa120]);

  return <div ref={chartContainerRef} className="w-full h-full" />;
}

export function RsiChart({ indicators }: { indicators: Indicator[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!containerRef.current || indicators.length === 0) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#999999',
        fontSize: 12,
        fontFamily: 'monospace',
      },
      grid: {
        vertLines: { color: '#1e2230' },
        horzLines: { color: '#1e2230' },
      },
      crosshair: {
        mode: 1,
        vertLine: { color: '#3a4060', width: 1, style: 1 },
        horzLine: { color: '#3a4060', width: 1, style: 1 },
      },
      rightPriceScale: {
        borderColor: '#1e2230',
      },
      timeScale: {
        borderColor: '#1e2230',
        timeVisible: true,
      },
    });

    chartRef.current = chart;

    const rsiData = indicators.map(d => ({ time: d.date as Time, value: d.rsi })).filter(d => d.value !== null) as any;

    const rsiSeries = chart.addLineSeries({
      color: '#c084fc',
      lineWidth: 2,
    });
    
    // Add reference lines
    const overboughtLine = chart.addLineSeries({
      color: '#666680',
      lineWidth: 1,
      lineStyle: 2,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    
    const oversoldLine = chart.addLineSeries({
      color: '#666680',
      lineWidth: 1,
      lineStyle: 2,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
    });

    if (rsiData.length) {
      rsiSeries.setData(rsiData);
      
      const firstTime = rsiData[0].time;
      const lastTime = rsiData[rsiData.length - 1].time;
      overboughtLine.setData([{ time: firstTime, value: 70 }, { time: lastTime, value: 70 }]);
      oversoldLine.setData([{ time: firstTime, value: 30 }, { time: lastTime, value: 30 }]);
    }

    chart.timeScale().fitContent();

    const handleResize = () => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth, height: containerRef.current.clientHeight });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
    };
  }, [indicators]);

  return <div ref={containerRef} className="w-full h-full" />;
}
