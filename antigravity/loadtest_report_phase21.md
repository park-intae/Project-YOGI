# Phase 21. YOGI 백엔드 API 부하 테스트 및 병목 분석 리포트

- **측정 일시**: 2026-12-08 10:28 (KST)
- **대상 환경**:
  - Backend: NestJS (`apps/backend`, `NODE_ENV=production`, Port `3002`)
  - Database: PostgreSQL 16 (`yogi_postgres_loadtest`, Port `5433`, 시드 요금제 102건 적재)
  - Load Tool: `k6 v2.4.0` (`apps/backend/loadtest/recommendations_vu50.js`)
- **부하 프로파일**:
  - Ramp-up `5s` → Steady **50 VUs** `25s` → Ramp-down `5s` (총 `35s`, iteration당 `sleep(0.5s)`)
  - 시나리오 (1 Iteration = 4 API 순차 호출):
    1. `POST /api/v1/recommendations` (세션 생성)
    2. `GET /api/v1/recommendations/:input_id` (Track 1 TOP 3 추천)
    3. `GET /api/v1/recommendations/:input_id/more?excluded_ids=...` (차순위 5개 추가 추천)
    4. `GET /api/v1/recommendations/:input_id/summary?dev_mode=true` (Track 2 요약, 외부 LLM 호출 제외)

---

## 1. 핵심 측정 결과 (VU 50 기준)

| 지표 (Metric) | 측정값 | 비고 |
| :--- | :--- | :--- |
| **총 HTTP 요청 수 (`http_reqs`)** | **11,596건** (`330.01 req/s`) | 2,899 iterations (`82.50 iter/s`) |
| **에러율 (`http_req_failed`)** | **0.00%** (0 / 11,596) | 모든 check 17,394 / 17,394 통과 (100%) |
| **전체 응답 시간 (`http_req_duration`)** | avg `5.53ms` / med `4.87ms` / **p(95) `10.73ms`** / max `58.07ms` | 임계치 `p(95)<500ms` 충족 |

### 엔드포인트별 상세 지연 시간

| 엔드포인트 | avg | med | p(90) | **p(95)** | max |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `POST /api/v1/recommendations` | `8.73ms` | `8.09ms` | `12.21ms` | **`14.75ms`** | `46.80ms` |
| `GET /api/v1/recommendations/:input_id/summary?dev_mode=true` | `4.72ms` | `4.40ms` | `6.71ms` | **`7.58ms`** | `53.83ms` |
| `GET /api/v1/recommendations/:input_id` | `4.35ms` | `4.15ms` | `6.10ms` | **`6.84ms`** | `40.27ms` |
| `GET /api/v1/recommendations/:input_id/more` | `4.33ms` | `4.13ms` | `6.08ms` | **`6.67ms`** | `58.07ms` |

---

## 2. 식별된 병목 지점 및 개선 방향

현재 요금제 102건 + `dev_mode=true` + 로컬 DB 환경에서는 VU 50 부하를 에러 없이 소화(`p95 10.73ms`)했으나, 코드 및 아키텍처 분석 결과 아래 **4가지 병목 지점**이 확인되었습니다.

### 1) `POST /api/v1/recommendations` 트랜잭션 내 다중 왕복 쿼리 (가장 높은 p95: `14.75ms`)
- **원인**: `RecommendationsService.createSession`의 `prisma.$transaction` 내부에서 `inputSession.create` → `userPlan.create` → `userDemand.create` → `inputSession.findUnique(include)` 순서로 **총 4회의 순차 DB 왕복**이 발생합니다.
- **개선 방향**: Prisma 중첩 생성(`nested create` + `include: { userPlan: true, userDemand: true }`)을 사용해 **단일 왕복 쿼리**로 축소하면 트랜잭션 점유 시간과 p95 지연을 크게 줄일 수 있습니다.

### 2) 조회 API 간 `getCandidatePlans()` DB 조회 및 인메모리 스코어링 중복 실행
- **원인**: 한 사용자의 추천 플로우에서 호출되는 `/recommendations/:id`, `/recommendations/:id/summary`, `/recommendations/:id/more` 3개 API가 모두 매 요청마다 `prisma.plan.findMany()`로 조건에 부합하는 **전체 요금제를 DB에서 재조회**하고, JS에서 전수 `calculatePlanScore()` + 정렬을 반복 실행합니다.
- **개선 방향**: 요금제 마스터 데이터는 일 1회(새벽 크론)만 갱신되는 준정적 데이터이므로, `Plan` 목록(또는 `getCandidatePlans` 결과)을 **Redis(`ioredis` 기설치) 또는 인메모리 캐시(TTL 적용)**로 캐싱하고, `telemetry:ingest` 시 캐시를 무효화합니다.

### 3) Track 2 (`/summary`) 실제 LLM 호출 시 외부 API 지연 및 Rate Limit 병목
- **원인**: 프로덕션 모드(`dev_mode=false`)에서는 `gemini-2.5-flash` 호출(타임아웃 10s)이 매 요청 발생합니다. 동일 `input_id` 재조회나 동일 후보 요금제 조합에 대한 캐시가 없어 동시 접속(VU 50+) 시 Gemini RPM/TPM 제한 및 503 에러율 급증 위험이 큽니다.
- **개선 방향**: `input_id` 및 `(userPlan + 추천 TOP3 조합 해시)` 기반 **Redis 요약 캐싱**을 적용해 중복 LLM 호출을 제거합니다.

### 4) 스키마 인덱스 및 커넥션 풀 관리
- **원인**: `InputSession.sessionId` 컬럼에 인덱스가 없고(`schema.prisma`), 동시성 증가 시 Prisma 기본 커넥션 풀 한계에 도달할 수 있습니다.
- **개선 방향**: `InputSession`에 `@@index([sessionId])` 추가 및 부하 테스트 기준(`connection_limit`) 튜닝을 검토합니다.

---

## 3. 성능 개선 구현 및 Before / After 재측정 결과

### 적용된 개선 사항
1. **`createSession` 단일 쿼리화** (`apps/backend/src/recommendations/recommendations.service.ts`): 4회 순차 쿼리(`$transaction` 내 `create` 3회 + `findUnique` 1회)를 Prisma `nested create` + `include` 단일 왕복 쿼리로 통합 및 생성 직후 세션 캐시 워밍.
2. **캐싱 계층 도입** (`apps/backend/src/common/cache/cache.service.ts`, `CacheModule`): `REDIS_URL` 환경변수 기반 `ioredis` 연동 및 인메모리 TTL 폴백 지원.
   - `plans:active` (TTL 3600s): 요금제 전체 목록 캐싱 및 메모리 내 조건 필터링 적용 (`TelemetryService.handleDailyPipeline` 완료 시 캐시 무효화).
   - `session:${inputId}` (TTL 300s): Track 1 / Track 2 / `/more` 간 중복 `inputSession.findUnique` 제거.
   - `summary:${inputId}` (TTL 3600s): 프로덕션 LLM 요약 응답 캐싱.
3. **스키마 인덱스 보강** (`apps/backend/prisma/schema.prisma`): `InputSession`에 `@@index([sessionId])` 추가.

### Before / After 비교 (동일 조건: 50 VUs, 35s)

| 지표 | Before (개선 전) | After (개선 후) | 개선율 |
| :--- | :---: | :---: | :---: |
| **총 요청 수 (`http_reqs`)** | 11,596건 (`330.01/s`) | 11,800건 (`332.47/s`) | +1.8% |
| **에러율 (`http_req_failed`)** | 0.00% | 0.00% | - |
| **전체 응답 시간 (`avg` / `med`)** | `5.53ms` / `4.87ms` | **`3.21ms`** / **`1.56ms`** | **-42.0% / -68.0%** |
| **전체 응답 시간 (`p95` / `max`)** | `10.73ms` / `58.07ms` | **`10.52ms`** / **`40.94ms`** | -2.0% / -29.5% |
| **`POST /recommendations` p(95)** | `14.75ms` | **`12.07ms`** | **-18.2%** |
| **`GET /recommendations/:id` p(95)** | `6.84ms` | **`2.20ms`** | **-67.8%** |
| **`GET /recommendations/:id/more` p(95)** | `6.67ms` | **`2.19ms`** | **-67.2%** |
| **`GET /recommendations/:id/summary` p(95)** | `7.58ms` | **`2.72ms`** | **-64.1%** |

