# 한국투자 Open API 인증 구조 정리
## 주제: 개인/일반법인 – Client Credentials(2-legged) 방식

### 1. 목적
이 문서는 한국투자 Open API의 **개인/일반법인 계정 인증 방식**을 구현하기 위해,  
토큰 발급/갱신 동작과 시스템 설계 시 유의사항을 coding agent가 정확히 이해하도록 정리한 것이다.

---

## 2. 인증 방식 개요

### 방식
- **Client Credentials**
- **2-legged OAuth 방식**
- 사용자 로그인/사용자 동의 절차 없이,
  **애플리케이션 자체의 자격 정보만으로 Access Token을 발급받는 구조**

### 의미
- 이 구조에서는 end-user 인증이 없다.
- 서버 또는 백엔드 애플리케이션이 API 서버에 직접 토큰을 요청한다.
- 따라서 토큰 발급 및 관리 책임은 클라이언트 앱이 아니라 **백엔드 서버**가 가져야 한다.

---

## 3. 토큰 발급 흐름

### 최초 발급
1. 애플리케이션이 한국투자 Open API 서버에 토큰 발급 요청
2. 요청 엔드포인트:
   - `POST /oauth2/tokenP`
3. 서버가 Access Token 발급
4. 발급 즉시 등록된 휴대폰 번호로 **토큰 발급 알림톡(LMS)** 발송

### API 호출
- 이후 모든 보호된 API 호출은 발급받은 Access Token을 사용해 수행한다.

---

## 4. Access Token 정책

### 유효기간
- Access Token 유효기간은 **24시간**

### 갱신 정책
- 토큰은 **6시간마다 갱신 발급 가능**
- 재발급 요청도 동일하게:
  - `POST /oauth2/tokenP`

### 재발급 동작 규칙
- **직전 발급 후 6시간 이내**
  - 신규 토큰이 아니라 **직전 토큰이 다시 전달됨**
- **직전 발급 후 6시간 이후**
  - **신규 토큰 발급**

### 구현 시 해석
즉, 토큰 API를 아무 때나 호출할 수는 있지만,
실제로 의미 있는 신규 토큰이 발급되는 최소 주기는 6시간이다.

---

## 5. 시퀀스 해석

### 정상 흐름
1. 클라이언트 서버 → `POST /oauth2/tokenP`
2. Open API 서버 → Access Token 반환
3. 클라이언트 서버 → Access Token으로 API 호출

### 토큰 만료 시
1. 기존 Access Token 만료 (24시간)
2. 만료 토큰으로 API 호출 시 실패
3. 클라이언트 서버 → `POST /oauth2/tokenP` 로 재발급 요청
4. Open API 서버 → Access Token 반환
5. 새 토큰으로 다시 API 호출

---

## 6. coding agent 구현 요구사항

### 핵심 요구사항
coding agent는 아래 요구사항을 만족하는 인증 모듈을 설계/구현해야 한다.

#### A. 서버 측 토큰 관리자 구현
- `appKey`, `appSecret` 등 자격 증명은 **클라이언트 앱에 두지 말고 서버에만 저장**
- 토큰 발급/저장/재사용/재발급을 담당하는 **TokenManager** 또는 동등한 컴포넌트 구현

#### B. 토큰 캐시
- Access Token을 메모리 또는 영속 스토리지(redis/file/db 등)에 저장
- 매 API 호출 때마다 토큰 발급 API를 다시 호출하지 말 것
- 현재 저장된 토큰이 유효하면 재사용

#### C. 만료 시간 추적
- 토큰 발급 시각(`issued_at`)을 함께 저장
- `expires_at = issued_at + 24h` 로 계산
- 만료 전에 재발급을 준비할 수 있도록 구현

#### D. 6시간 재발급 규칙 반영
- `last_issued_at + 6h` 이전에 재발급 요청해도 새 토큰이 아닐 수 있음
- 따라서 무조건 짧은 주기로 재발급하지 말고, 최소한 이 정책을 고려해 로직 설계

#### E. 장애 복구 로직
- API 호출 시 인증 실패(예: 토큰 만료/무효) 발생 시:
  1. 토큰 재발급 시도
  2. 새 토큰으로 1회 재시도
- 무한 재시도는 금지

#### F. 알림톡(LMS) 발생 고려
- 토큰 발급 시마다 등록된 휴대폰으로 **토큰 발급 알림톡(LMS)** 이 발송됨
- 따라서 불필요한 재발급 호출을 줄여야 함
- 빈번한 배치/멀티프로세스 환경에서 중복 발급이 발생하지 않도록 주의

---

## 7. 권장 설계 방안

### 권장 전략
- 기본적으로는 **현재 토큰을 최대한 재사용**
- 아래 상황에서만 재발급:
  - 저장된 토큰이 없음
  - 토큰 만료
  - API 인증 실패 발생
  - 운영 정책상 사전 갱신이 필요한 경우

### 사전 갱신 추천
- 완전 만료 직전이 아니라, 예를 들어 만료 10~30분 전에 선갱신하는 방식 가능
- 단, 6시간 규칙을 고려해야 함

### 멀티 인스턴스 환경
여러 서버 인스턴스가 동시에 실행되는 경우:
- 분산락 또는 중앙 캐시(redis)를 사용해
- 여러 인스턴스가 동시에 `/oauth2/tokenP` 를 호출하지 않도록 할 것

---

## 8. coding agent가 구현해야 할 함수 예시

### 필수 함수
- `request_access_token()`
  - `POST /oauth2/tokenP` 호출
- `get_valid_access_token()`
  - 저장된 토큰이 유효하면 반환
  - 없거나 만료면 재발급
- `refresh_access_token_if_needed()`
  - 만료 여부/정책 기준으로 재발급 판단
- `authorized_api_call(...)`
  - 토큰 첨부하여 API 호출
  - 인증 실패 시 토큰 재발급 후 1회 재시도

---

## 9. 상태 관리 예시

저장해야 할 최소 정보:

- `access_token`
- `issued_at`
- `expires_at`
- `last_token_request_at`

선택적으로:
- `token_type`
- `request_trace_id`
- `last_refresh_result`

---

## 10. 주의사항

- 토큰 발급 API를 매 요청마다 호출하지 말 것
- 프론트엔드 브라우저/모바일 앱에 app secret 노출 금지
- 24시간 만료와 6시간 갱신 정책을 혼동하지 말 것
  - **유효기간 24시간**
  - **신규 토큰 발급 기준 6시간**
- 발급 시 알림톡(LMS)이 가므로 운영 중 과도한 호출은 사용자 경험에 악영향 가능

---

## 11. coding agent에게 전달할 구현 목표

다음 목표를 충족하는 인증 모듈을 작성하라:

1. 한국투자 Open API의 개인/일반법인 인증 구조를 Client Credentials 방식으로 구현
2. `POST /oauth2/tokenP` 를 이용해 Access Token 발급
3. 토큰 24시간 유효기간 관리
4. 6시간 재발급 규칙 반영
5. 토큰 캐시 및 재사용
6. 인증 실패 시 재발급 후 1회 재시도
7. 중복 토큰 발급 방지
8. 불필요한 LMS 발생을 최소화하는 방향으로 설계

---

## 12. 간단한 의사코드

```pseudo
function get_valid_access_token():
    token = load_token()

    if token does not exist:
        return issue_new_token()

    if now >= token.expires_at:
        return issue_new_token()

    return token.access_token


function issue_new_token():
    response = POST /oauth2/tokenP
    save {
        access_token,
        issued_at = now,
        expires_at = now + 24h
    }
    return access_token


function authorized_api_call(request):
    token = get_valid_access_token()
    response = call_api(request, token)

    if response indicates auth failure:
        token = issue_new_token()
        response = call_api(request, token)

    return response