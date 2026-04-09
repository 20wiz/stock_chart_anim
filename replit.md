# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Artifacts

### KOSPI 차트 (`artifacts/kospi-chart`, preview path: `/`)

React + Vite web app. KOSPI daily candlestick chart with technical indicators.

**Features:**
- Candlestick chart using lightweight-charts library (Korean style: red=up, blue=down)
- Volume histogram panel
- MA20, MA60, MA120 moving average overlays (toggleable)
- RSI indicator panel with 70/30 overbought/oversold lines
- Stock selector (20 KOSPI stocks)
- Date range selector: 3M, 6M, 1Y, 2Y, 3Y
- Real-time price, change, and % change display

**API endpoints (api-server):**
- `GET /api/stocks` — list available KOSPI stocks
- `GET /api/stocks/:symbol/ohlcv` — get OHLCV candle data
- `GET /api/stocks/:symbol/indicators` — get MA20/60/120 and RSI data

**Note:** Stock data is generated algorithmically (no external API key needed). The data generator uses a seeded RNG based on the stock symbol to ensure consistent, realistic price movements.
