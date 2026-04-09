import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const REAL_BASE_URL = "https://openapi.koreainvestment.com:9443";
const DEMO_BASE_URL = "https://openapivts.koreainvestment.com:29443";
const DEFAULT_CONFIG_PATHS = [
  process.env["KIS_CONFIG_PATH"],
  path.resolve(process.cwd(), "kis_devlp.yaml"),
  path.resolve(process.cwd(), "..", "kis_devlp.yaml"),
].filter((value): value is string => Boolean(value));

export interface KisSettings {
  appKey: string;
  appSecret: string;
  baseUrl: string;
  envName: "real" | "demo";
  source: string;
}

interface KisTokenResponse {
  access_token?: string;
  expires_in?: number;
}

export interface KisResponse<T = unknown> {
  rt_cd?: string;
  msg_cd?: string;
  msg1?: string;
  output?: T;
  output1?: unknown;
  output2?: unknown;
  [key: string]: unknown;
}

function stripQuotes(value: string) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseYamlLike(contents: string) {
  const result: Record<string, string> = {};
  const stack: Array<{ indent: number; prefix: string }> = [{ indent: -1, prefix: "" }];

  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.replace(/\t/g, "  ");
    const withoutComment = line.replace(/\s+#.*$/, "");
    if (!withoutComment.trim()) {
      continue;
    }

    const indent = withoutComment.match(/^\s*/)![0].length;
    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }

    const sectionMatch = /^([A-Za-z0-9_.-]+):\s*$/.exec(withoutComment.trim());
    if (sectionMatch) {
      const prefix = stack[stack.length - 1].prefix + sectionMatch[1].toLowerCase() + ".";
      stack.push({ indent, prefix });
      continue;
    }

    const kvMatch = /^([A-Za-z0-9_.-]+):\s*(.*)$/.exec(withoutComment.trim());
    if (!kvMatch) {
      continue;
    }

    const key = stack[stack.length - 1].prefix + kvMatch[1].toLowerCase();
    result[key] = stripQuotes(kvMatch[2]);
  }

  return result;
}

function pickFirst(...values: Array<string | undefined | null>) {
  const value = values.find((item) => item && item.trim().length > 0);
  return value?.trim();
}

function pickYaml(map: Record<string, string>, ...keys: string[]) {
  for (const key of keys) {
    const value = map[key.toLowerCase()];
    if (value && value.trim().length > 0) {
      return value.trim();
    }
  }
  return undefined;
}

function readSettingsFromPath(filePath: string): Record<string, string> | null {
  if (!existsSync(filePath)) {
    return null;
  }
  return parseYamlLike(readFileSync(filePath, "utf8"));
}

export function loadKisSettings(): KisSettings | null {
  const candidates: Record<string, string> = {};
  const configPath = DEFAULT_CONFIG_PATHS.find((candidate) => existsSync(candidate));
  if (configPath) {
    const yamlValues = readSettingsFromPath(configPath);
    if (yamlValues) {
      Object.assign(candidates, yamlValues);
    }
  }

  const appKey = pickFirst(
    process.env["KIS_APP_KEY"],
    process.env["KIS_APPKEY"],
    process.env["APP_KEY"],
    process.env["APPKEY"],
    pickYaml(candidates, "appkey", "app_key", "kis.appkey", "kis.app_key"),
  );
  const appSecret = pickFirst(
    process.env["KIS_APP_SECRET"],
    process.env["KIS_APPSECRET"],
    process.env["APP_SECRET"],
    process.env["APPSECRET"],
    pickYaml(candidates, "appsecret", "app_secret", "kis.appsecret", "kis.app_secret"),
  );
  const baseUrl = pickFirst(
    process.env["KIS_BASE_URL"],
    process.env["KIS_REST_BASE_URL"],
    pickYaml(
      candidates,
      "base_url",
      "rest_base_url",
      "kis.base_url",
      "kis.rest_base_url",
    ),
  );
  const envName = (process.env["KIS_ENV"] ?? process.env["KIS_MODE"] ?? "").toLowerCase();

  if (!appKey || !appSecret) {
    return null;
  }

  const effectiveEnv: "real" | "demo" =
    envName === "demo" || baseUrl?.includes("vts") ? "demo" : "real";

  return {
    appKey,
    appSecret,
    baseUrl: baseUrl ?? (effectiveEnv === "demo" ? DEMO_BASE_URL : REAL_BASE_URL),
    envName: effectiveEnv,
    source: configPath ?? "env",
  };
}

export class KisClient {
  private tokenCache: { token: string; expiresAt: number } | null = null;

  constructor(private readonly settings: KisSettings) {}

  static fromEnvironment() {
    const settings = loadKisSettings();
    return settings ? new KisClient(settings) : null;
  }

  private async getToken() {
    const cached = this.tokenCache;
    if (cached && cached.expiresAt > Date.now() + 30_000) {
      return cached.token;
    }

    const url = new URL("/oauth2/tokenP", this.settings.baseUrl);
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        grant_type: "client_credentials",
        appkey: this.settings.appKey,
        appsecret: this.settings.appSecret,
      }),
    });

    if (!response.ok) {
      throw new Error(`KIS token request failed (${response.status})`);
    }

    const payload = (await response.json()) as KisTokenResponse;
    if (!payload.access_token) {
      throw new Error("KIS token response did not include access_token");
    }

    const expiresInMs =
      typeof payload.expires_in === "number" && payload.expires_in > 0
        ? payload.expires_in * 1000
        : 23 * 60 * 60 * 1000;
    this.tokenCache = {
      token: payload.access_token,
      expiresAt: Date.now() + expiresInMs,
    };

    return payload.access_token;
  }

  async request<T>(pathName: string, trId: string, params: Record<string, string>) {
    const token = await this.getToken();
    const url = new URL(pathName, this.settings.baseUrl);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    const response = await fetch(url, {
      method: "GET",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        authorization: `Bearer ${token}`,
        appkey: this.settings.appKey,
        appsecret: this.settings.appSecret,
        tr_id: trId,
      },
    });

    if (!response.ok) {
      throw new Error(`KIS request failed (${response.status}) for ${pathName}`);
    }

    const payload = (await response.json()) as KisResponse<T>;
    if (payload.rt_cd && payload.rt_cd !== "0") {
      throw new Error(
        `KIS API error ${payload.rt_cd}${payload.msg_cd ? `/${payload.msg_cd}` : ""}: ${
          payload.msg1 ?? "unknown"
        }`,
      );
    }

    return payload;
  }

  async getDomesticItemDaily(params: { symbol: string; from: string; to: string }) {
    return this.request<Record<string, unknown>[]>(
      "/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice",
      "FHKST03010100",
      {
        FID_COND_MRKT_DIV_CODE: "J",
        FID_INPUT_ISCD: params.symbol,
        FID_INPUT_DATE_1: params.from,
        FID_INPUT_DATE_2: params.to,
        FID_PERIOD_DIV_CODE: "D",
        FID_ORG_ADJ_PRC: "0",
      },
    );
  }

  async getDomesticIndexDaily(params: { symbol: string; from: string; to: string }) {
    return this.request<Record<string, unknown>[]>(
      "/uapi/domestic-stock/v1/quotations/inquire-daily-indexchartprice",
      "FHKUP03500100",
      {
        FID_COND_MRKT_DIV_CODE: "U",
        FID_INPUT_ISCD: params.symbol,
        FID_INPUT_DATE_1: params.from,
        FID_INPUT_DATE_2: params.to,
        FID_PERIOD_DIV_CODE: "D",
      },
    );
  }

  async getOverseasDaily(params: {
    exchange: string;
    symbol: string;
    to: string;
    adjusted: boolean;
  }) {
    return this.request<Record<string, unknown>[]>(
      "/uapi/overseas-price/v1/quotations/dailyprice",
      "HHDFS76240000",
      {
        AUTH: "",
        EXCD: params.exchange,
        SYMB: params.symbol,
        GUBN: "0",
        BYMD: params.to,
        MODP: params.adjusted ? "1" : "0",
      },
    );
  }

  async getOverseasIndexDaily(params: {
    exchange: string;
    symbol: string;
    to: string;
    adjusted: boolean;
  }) {
    try {
      return await this.request<Record<string, unknown>[]>(
        "/uapi/overseas-price/v1/quotations/inquire-daily-chartprice",
        "HHDFS76410000",
        {
          AUTH: "",
          EXCD: params.exchange,
          SYMB: params.symbol,
          GUBN: "0",
          BYMD: params.to,
          MODP: params.adjusted ? "1" : "0",
        },
      );
    } catch {
      return this.getOverseasDaily(params);
    }
  }
}

