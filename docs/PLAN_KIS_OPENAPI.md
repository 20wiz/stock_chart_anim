# 한국투자 오픈API 연동 계획

본 문서는 [koreainvestment/open-trading-api](https://github.com/koreainvestment/open-trading-api) 샘플 저장소와 [KIS Developers 포털](https://apiportal.koreainvestment.com/)을 참고해, 이 레포(`Stock-Chart-Viewer`)에 실시간·실데이터를 붙일 때의 통합 계획을 정리한다.

## 1. 참고 저장소에서 가져올 것


| 구분        | 내용                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **역할**    | 공식 API 스펙이 아니라 **Python 호출 예시·인증 흐름·TR(기능) 단위 샘플** 참고용. 샘플 코드는 별도 공지 없이 바뀔 수 있고, 활용 결과에 대한 책임은 사용자에게 있다는 [저장소 유의사항](https://github.com/koreainvestment/open-trading-api)을 따른다. |
| **핵심 파일** | `examples_user/kis_auth.py`, `domestic_stock/`*, `overseas_stock/`*, 필요 시 `examples_llm/`의 단일 기능 폴더                                                                            |
| **설정 개념** | 앱키·앱시크릿, **실전(prod) / 모의(vps)**, REST 접근토큰 발급·재발급(호출 제한), WebSocket용 별도 키                                                                                                      |
| **정본**    | API URL·파라미터·응답 형식은 **[KIS Developers 포털](https://apiportal.koreainvestment.com/) 문서**를 기준으로 한다.                                                                               |


이 레포는 **pnpm + TypeScript**이므로 Python을 그대로 런타임 의존성으로 두기보다, 샘플과 동일한 **REST 요청 패턴을 Node(`api-server`)에서 구현**하는 것이 목표다.

## 2. 아키텍처 원칙

1. **브라우저는 KIS에 직접 호출하지 않는다.** 앱키·시크릿은 **서버 환경 변수**에만 둔다 (`artifacts/api-server` 또는 별도 BFF).
2. **프론트는 내부 API만 사용**한다. (`/api/stocks`, `/api/stocks/{symbol}/ohlcv` 등 — `lib/api-spec/openapi.yaml` 기준)
3. **데이터 소스는 교체 가능**하게 설계한다. 예: `mock` | `kis` (+ 필요 시 캐시 레이어).

이렇게 하면 OpenAPI → Orval → `@workspace/api-client-react` 파이프는 유지하고, 서버 구현만 갈아끼울 수 있다.

## 3. 단계별 계획

### Phase 0 — 사전 조건

- KIS 계정, Open API 서비스 신청, **모의·실전 앱키** 준비 ([포털 안내](https://apiportal.koreainvestment.com/about-howto)).
- 포털 문서에서 **일봉(또는 목표 주기) OHLCV**, **현재가·전일대비**, **국내 지수**, **해외(나스닥 등)** 에 대응하는 **API ID(TR)** 를 확정한다. (샘플의 `domestic_stock_functions.py` 등으로 역추적 가능)

### Phase 1 — 서버 인증·HTTP 클라이언트

- `kis_auth.py`와 같은 흐름을 **TypeScript 모듈**로 이식: 토큰 발급, 만료 시 갱신, **발급 빈도 제한**에 맞는 재사용·캐시.
- 설정 예: `KIS_APP_KEY`, `KIS_APP_SECRET`, `KIS_ENV=prod|vps` — `artifacts/api-server/.env.example`에 문서화.
- 공통: `fetch`, 타임아웃, 재시도 정책, 에러 로깅 시 시크릿 마스킹.

### Phase 2 — 도메인 매핑 (KIS → 내부 스키마)

- **종목 목록**: (A) KIS 검색·마스터 API로 보강하거나, (B) 현재처럼 **고정 목록 + 코드 검증**으로 시작 후 확장.
- **OHLCV**: KIS 응답을 `OhlcvCandle`(date, open, high, low, close, volume)로 변환. 휴장일, 타임존, 봉 주기 정책을 포털 스펙과 일치시킨다.
- **현재가·등락·등락률**: `docs/GOALS.md`의 가격 정보에 맞추려면 별도 시세 API 연동과 내부 DTO 확장을 검토하고, 필요 시 OpenAPI에 선택 필드를 추가한 뒤 orval 재생성.
- **MA·RSI**: KIS에 의존하지 않고 **서버에서 OHLCV 기반 계산**을 유지하는 편이 단순하고 일관된다.

### Phase 3 — `api-server` 라우트 연동

- `artifacts/api-server`의 종목·OHLCV·지표 라우트를 **Provider 패턴**으로 분리: `MockMarketDataProvider` / `KisMarketDataProvider`.
- 환경 변수 등으로 소스 전환. **키가 없으면 mock**으로 동작하게 해 CI·기여자 로컬이 깨지지 않게 한다.
- **캐싱**: `(symbol, from, to, interval)` 등 키로 짧은 TTL 캐시를 두어 호출 한도를 완화한다. (샘플 README의 `EGW00201` 등 제한 참고)

### Phase 4 — 지수 (KOSPI / NASDAQ)

- 포털·샘플의 **지수용 코드 규칙**을 확인한 뒤, 내부 `symbol`을 일반 종목과 **동일 path**로 둘지, **별도 리소스**(`/indices/...` 등)로 둘지 결정한다.
- `docs/GOALS.md`의 “KOSPI 지수·NASDAQ 지수 선택”과 OpenAPI·프론트 종목 선택 UI를 함께 맞춘다.

### Phase 5 — (선택) 실시간·WebSocket

- 샘플의 `*_functions_ws.py`는 실시간 호가 등에 가깝고, 일봉 차트와 단계가 다르다.
- 요구가 생기면 **별도 모듈·연결 수명·재연결** 정책을 문서화해 단계적으로 도입한다.

### Phase 6 — 문서·운영

- `README.md`: KIS 연동 시 필요한 계정, 환경 변수, **모의투자 권장**, API 호출 제한 안내.
- 본 파일과 `docs/GOALS.md`의 역할을 구분: **GOALS = 제품 목표**, **본 문서 = 외부 API 연동 로드맵**.

## 4. 초기 범위에서 제외할 것

- **Python 저장소를 서브모듈로 두고 런타임에 호출**: 배포·디버깅 복잡도가 커지므로 원칙적으로 **Node 단일 스택**을 유지한다.
- **strategy_builder / backtester / MCP**: 자동매매·백테스트·외부 MCP는 차트 뷰어 핵심 범위를 넘으면 **참고만** 하고 당장 통합하지 않는다.

## 5. 성공 기준

- 모의투자 키만으로 **최소 1종목의 일봉 OHLCV**가 내부 API를 거쳐 차트에 표시된다.
- 키가 없을 때 **기존 mock**과 동일하게 동작한다.
- 앱키·시크릿이 **프론트 번들·클라이언트 로그에 노출되지 않는다**.

## 6. 구현 현황 (요약)

`api-server`에 **최소 연동**이 들어가 있습니다.

- `KIS_APP_KEY` / `KIS_APP_SECRET`(및 선택 `KIS_BASE_URL`)이 있으면 **일봉 OHLCV**를 KIS에서 먼저 가져옵니다.
- **6자리 숫자**: 국내 종목 `inquire-daily-itemchartprice`
- **KOSPI**: 국내 업종 지수 `inquire-daily-indexchartprice` (기본 업종코드 `0001`)
- **NASDAQ**: 해외 지수 `inquire-daily-chartprice` (기본 `.IXIC`, `KIS_NASDAQ_INDEX_ISCD`로 변경)
- **그 외 티커**(예: AAPL): 나스닥 `dailyprice` (EXCD `NAS`)
- KIS 실패·빈 응답 시 기존과 같이 Yahoo → 합성 데이터 순으로 폴백합니다.

## 7. 관련 문서

- [docs/GOALS.md](./GOALS.md) — 제품 구현 목표
- [README.md](../README.md) — 설치·실행·환경 변수

