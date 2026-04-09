import { Router, type IRouter } from "express";
import { listInstrumentSummaries } from "../lib/stock-universe";
import { KisClient } from "../services/kis";
import { MarketDataService } from "../services/market-data";

const router: IRouter = Router();
const marketData = new MarketDataService(KisClient.fromEnvironment());

function parseDateParam(value: unknown, fallback: string) {
  if (typeof value !== "string" || !value.trim()) {
    return fallback;
  }
  const normalized = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return normalized;
  }
  if (/^\d{8}$/.test(normalized)) {
    return `${normalized.slice(0, 4)}-${normalized.slice(4, 6)}-${normalized.slice(6, 8)}`;
  }
  return fallback;
}

function toCompactDate(isoDate: string) {
  return isoDate.replaceAll("-", "");
}

function parseBool(value: unknown, fallback = false) {
  if (value == null) {
    return fallback;
  }
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    return value !== 0;
  }
  const normalized = String(value).trim().toLowerCase();
  if (!normalized) {
    return fallback;
  }
  return ["1", "true", "yes", "y", "on"].includes(normalized);
}

function parseLimit(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
}

router.get("/stocks", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(listInstrumentSummaries());
});

router.get("/stocks/:symbol/ohlcv", async (req, res) => {
  const symbol = req.params.symbol;
  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const defaultFrom = new Date(now);
  defaultFrom.setMonth(defaultFrom.getMonth() - 6);

  const from = parseDateParam(req.query["from"], defaultFrom.toISOString().slice(0, 10));
  const to = parseDateParam(req.query["to"], defaultTo);
  const timeframe = (typeof req.query["timeframe"] === "string"
    ? req.query["timeframe"].toUpperCase()
    : "D") as "D" | "W" | "M" | "Y";
  const adjusted = parseBool(req.query["adjusted"], true);
  const limit = parseLimit(req.query["limit"]);

  try {
    const result = await marketData.getOhlcv({
      symbol,
      from,
      to,
      timeframe: ["D", "W", "M", "Y"].includes(timeframe) ? timeframe : "D",
      adjusted,
      limit,
    });

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Chart-Source", result.source);
    res.json(result.candles);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    res.status(400).json({ error: message });
  }
});

router.get("/stocks/:symbol/indicators", async (req, res) => {
  const symbol = req.params.symbol;
  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const defaultFrom = new Date(now);
  defaultFrom.setMonth(defaultFrom.getMonth() - 6);

  const from = parseDateParam(req.query["from"], defaultFrom.toISOString().slice(0, 10));
  const to = parseDateParam(req.query["to"], defaultTo);
  const timeframe = (typeof req.query["timeframe"] === "string"
    ? req.query["timeframe"].toUpperCase()
    : "D") as "D" | "W" | "M" | "Y";
  const adjusted = parseBool(req.query["adjusted"], true);
  const limit = parseLimit(req.query["limit"]);

  try {
    const result = await marketData.getIndicators({
      symbol,
      from,
      to,
      timeframe: ["D", "W", "M", "Y"].includes(timeframe) ? timeframe : "D",
      adjusted,
      limit,
    });

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Chart-Source", result.source);
    res.json(result.indicators);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    res.status(400).json({ error: message });
  }
});

export default router;
