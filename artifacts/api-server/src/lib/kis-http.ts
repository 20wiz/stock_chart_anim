import { clearKisTokenCache, getKisAccessToken, kisBaseUrl } from "./kis-auth.js";

type KisGetResult = {
  ok: boolean;
  status: number;
  data: Record<string, unknown>;
  trContOut: string;
};

function headerGet(res: Response, name: string): string {
  const v = res.headers.get(name);
  if (v) return v;
  const alt = res.headers.get(name.toLowerCase());
  return alt ?? "";
}

/**
 * KIS REST GET. `tr_cont` 연속조회 시 이전 응답의 tr_cont를 그대로 넘긴다.
 */
export async function kisGetJson(
  path: string,
  trId: string,
  query: Record<string, string>,
  trCont = "",
): Promise<KisGetResult> {
  const token = await getKisAccessToken();
  const base = kisBaseUrl();
  const url = new URL(path.startsWith("http") ? path : `${base}${path}`);
  if (!path.startsWith("http")) {
    for (const [k, v] of Object.entries(query)) {
      url.searchParams.set(k, v);
    }
  }

  const res = await fetch(url, {
    method: "GET",
    headers: {
      authorization: `Bearer ${token}`,
      appkey: process.env.KIS_APP_KEY ?? "",
      appsecret: process.env.KIS_APP_SECRET ?? "",
      "Content-Type": "application/json; charset=UTF-8",
      tr_id: trId,
      custtype: "P",
      tr_cont: trCont,
    },
  });

  const trContOut =
    headerGet(res, "tr_cont") || headerGet(res, "tr-cont") || "";

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { _raw: text } as Record<string, unknown>;
  }

  if (res.status === 401) {
    clearKisTokenCache();
  }

  return { ok: res.ok, status: res.status, data, trContOut };
}
