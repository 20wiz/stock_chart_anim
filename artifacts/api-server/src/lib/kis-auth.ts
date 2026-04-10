/** 한국투자증권 Open API 접근 토큰 (메모리 캐시). */

let cached: { token: string; expiresAtMs: number } | null = null;

export function kisConfigured(): boolean {
  const k = process.env.KIS_APP_KEY?.trim();
  const s = process.env.KIS_APP_SECRET?.trim();
  return !!(k && s);
}

export function kisBaseUrl(): string {
  const raw =
    process.env.KIS_BASE_URL?.trim() ||
    "https://openapi.koreainvestment.com:9443";
  return raw.replace(/\/+$/, "");
}

function parseExpiredMs(body: Record<string, unknown>): number {
  const expStr = body.access_token_token_expired;
  if (typeof expStr === "string") {
    const t = Date.parse(expStr.replace(" ", "T"));
    if (!Number.isNaN(t)) return t;
  }
  const sec = body.expires_in;
  if (typeof sec === "number" && sec > 0) {
    return Date.now() + sec * 1000;
  }
  return Date.now() + 23 * 60 * 60 * 1000;
}

export async function getKisAccessToken(): Promise<string> {
  if (!kisConfigured()) {
    throw new Error("KIS_APP_KEY / KIS_APP_SECRET not set");
  }

  const now = Date.now();
  if (cached && cached.expiresAtMs - 120_000 > now) {
    return cached.token;
  }

  const url = `${kisBaseUrl()}/oauth2/tokenP`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      Accept: "application/json",
    },
    body: JSON.stringify({
      grant_type: "client_credentials",
      appkey: process.env.KIS_APP_KEY,
      appsecret: process.env.KIS_APP_SECRET,
    }),
  });

  const text = await res.text();
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`KIS token: invalid JSON (${res.status})`);
  }

  if (!res.ok) {
    throw new Error(
      `KIS token HTTP ${res.status}: ${data.msg1 ?? data.error ?? text}`,
    );
  }

  const token = data.access_token;
  if (typeof token !== "string" || !token) {
    throw new Error("KIS token: missing access_token");
  }

  cached = {
    token,
    expiresAtMs: parseExpiredMs(data),
  };
  return token;
}

export function clearKisTokenCache(): void {
  cached = null;
}
