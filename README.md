# Stock Chart Viewer

pnpm 기반 모노레포입니다. 차트 UI는 `artifacts/kospi-chart`, REST API는 `artifacts/api-server`에 있습니다.

## 요구 사항

- [Node.js](https://nodejs.org/) (LTS 권장)
- [pnpm](https://pnpm.io/) — 루트 `package.json`의 `preinstall` 때문에 **npm/yarn으로 설치하면 중단됩니다.** 반드시 pnpm을 사용하세요.

## 설치

저장소 루트에서:

```bash
pnpm install
```

## 빌드

전체 워크스페이스 타입체크와 각 패키지의 `build` 스크립트를 실행합니다.

```bash
pnpm build
```

개별 패키지만 빌드할 때는 필터를 사용합니다.

```bash
pnpm --filter @workspace/kospi-chart build
pnpm --filter @workspace/api-server build
```

## 환경 변수 (.env)

로컬 기본값은 각 패키지의 `.env`에 두면 됩니다. 저장소에는 비밀이 없으므로 템플릿만 `*.env.example`로 올려 두었고, 실제 `.env`는 `.gitignore`에 포함됩니다.

| 패키지 | 파일 | 변수 |
|--------|------|------|
| `artifacts/kospi-chart` | `.env` | `PORT`, `BASE_PATH`, (선택) `API_PROXY_TARGET` — 기본 프록시 대상 `http://127.0.0.1:3000` |
| `artifacts/api-server` | `.env` | `PORT`, (선택) **한국투자 Open API** `KIS_APP_KEY`, `KIS_APP_SECRET`, `KIS_BASE_URL` — 설정 시 일봉을 KIS 우선 조회, 실패 시 Yahoo·합성으로 폴백. 자세한 항목은 `artifacts/api-server/.env.example` 참고. |

`api-server`의 `pnpm start`는 **Node.js 20.6+**의 `--env-file=.env`로 위 파일을 읽습니다.

최초에는 예시를 복사합니다.

```bash
cp artifacts/kospi-chart/.env.example artifacts/kospi-chart/.env
cp artifacts/api-server/.env.example artifacts/api-server/.env
```

## 실행

### KOSPI 차트 웹앱 (Vite 개발 서버)

`artifacts/kospi-chart`의 Vite 설정은 **`PORT`와 `BASE_PATH`가 없으면 시작하지 않습니다.** 위처럼 `.env`에 두거나, 아래처럼 셸에서 직접 넣을 수 있습니다.

```bash
# .env 없이 한 줄로 (Git Bash / macOS / Linux)
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/kospi-chart dev
```

Windows **Git Bash**에서는 `BASE_PATH=/` 가 MSYS 경로 변환으로 `Program Files/Git` 쪽으로 잘못 잡힐 수 있습니다. **`artifacts/kospi-chart/.env`에 `BASE_PATH=/`를 두는 것**을 권장합니다(또는 `BASE_PATH=//` 한 줄). Vite 설정은 이런 오탐 경로를 웹 루트 `/`로 되돌리도록 처리합니다.

Windows PowerShell 예시:

```powershell
$env:PORT = "5173"
$env:BASE_PATH = "/"
pnpm --filter @workspace/kospi-chart dev
```

브라우저에서 터미널에 표시된 주소(예: `http://localhost:5173`)로 접속합니다.

프로덕션 번들을 미리보기만 할 때는 빌드 후:

```bash
PORT=4173 BASE_PATH=/ pnpm --filter @workspace/kospi-chart build
PORT=4173 BASE_PATH=/ pnpm --filter @workspace/kospi-chart serve
```

### API 서버

`PORT`가 필요합니다. 먼저 빌드한 뒤 실행합니다.

```bash
pnpm --filter @workspace/api-server build
pnpm --filter @workspace/api-server start
```

(`artifacts/api-server/.env`의 `PORT`를 사용합니다.)

개발용으로 빌드와 실행을 한 번에 하려면(`api-server`의 `dev` 스크립트; Unix 스타일 셸에서 `export` 사용):

```bash
pnpm --filter @workspace/api-server dev
```

Windows에서는 위 `dev` 스크립트가 호환되지 않을 수 있으므로, **`build` 후 `start`를 쓰는 방식**을 권장합니다.

### API와 차트를 함께 로컬에서 쓸 때

프론트엔드는 **`/api` 상대 경로**로 호출합니다. `kospi-chart` 개발 서버는 `vite.config.ts`의 **`server.proxy`**로 `/api`를 `API_PROXY_TARGET`(기본 `http://127.0.0.1:3000`)로 넘깁니다. API를 먼저 띄운 뒤 차트 `dev`를 실행하면 됩니다.

## 기타 아티팩트

`artifacts/mockup-sandbox`도 Vite 기반이며, 마찬가지로 `PORT`와 `BASE_PATH`가 필요합니다.

```bash
PORT=5180 BASE_PATH=/ pnpm --filter @workspace/mockup-sandbox dev
```
