<div align="center">

# 📱 Project YOGI (v1.12)
**알뜰폰 요금제 AI 맞춤 추천 모노레포 플랫폼**

![Next.js](https://img.shields.io/badge/Next.js-16.2-black?style=flat&logo=next.js)
![NestJS](https://img.shields.io/badge/NestJS-11.0-E0234E?style=flat&logo=nestjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat&logo=typescript)
![Turborepo](https://img.shields.io/badge/Turborepo-2.10-EF4444?style=flat&logo=turborepo)
![Docker](https://img.shields.io/badge/Docker-24.0-2496ED?style=flat&logo=docker)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-CI%2FCD-2088FF?style=flat&logo=githubactions)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat&logo=postgresql)

*"사용자의 통신비를 진단하고 최적의 알뜰폰 요금제를 AI가 즉시 제안하는 극도의 심리스(Seamless) 서비스"*

</div>

---

## 🎯 프로젝트 주요 목표 (Project Goals)

- **비회원 기반 극도의 심리스 UX (Seamless UX)**: 대시보드나 복잡한 회원가입 없이, 접속 즉시 폼을 입력하고 추천 결과를 확인하는 단일 페이지(Single-Flow) 레이아웃.
- **알뜰폰 전용 정밀 큐레이션 (Pivot)**: MNO 통신 3사 의존성을 제거하고, 알뜰폰 요금제와 망(Network) 기반으로 사용자의 최적 절약 금액 및 맞춤 추천을 계산.
- **투트랙(Two-Track) 하이브리드 추천 아키텍처**: 가중치 기반 다차원 정량 스코어링 응답(<100ms)과 Gemini AI 맞춤 추천 사유 생성(/summary)을 병렬 분리하여 추천 정확도와 초기 렌더링 속도 동시 확보.
- **Data-centric 파이프라인**: 우체국 알뜰폰 스크래퍼 및 API 데이터를 가공하여 DB에 적재하며, AI 프롬프트를 데이터로 격리(Markdown)하여 런타임 안정성 증대.
- **모노레포 및 CI/CD 자동화**: npm Workspaces + Turborepo 기반 아키텍처와 Docker 멀티 스테이지 빌드, GitHub Actions 파이프라인 구성.

---

## 🌟 주요 업그레이드 내역 (Phases 16~22)

- **Phase 16 - 비동기 추가 추천 (Load More)**: 상위 3개 요금제 외 차순위 요금제 추가 추천을 위한 비동기 페이징(`/more`) 구축.
- **Phase 17 - 투트랙(Two-Track) AI 속도 혁신**: 요금제 정량 데이터 즉시 반환(<100ms) 후 AI 요약 코멘트를 비동기(`.../summary`)로 병렬 페칭하는 투트랙 UX 도입.
- **Phase 18 - Turborepo 모노레포 도입**: `apps/frontend`, `apps/backend`, `packages/shared-types` 구조로 전면 재구성하고 Turborepo 캐시 및 빌드 파이프라인 구축.
- **Phase 19 - CI/CD 파이프라인 & Docker 자동화**: GitHub Actions CI (`ci.yml`), CD (`cd.yml`), 멀티 스테이지 Dockerfile 및 `docker-compose.yml` 오케스트레이션 구성.
- **Phase 20 - 가중치 기반 다차원 정량 스코어링 고도화 & 테스트 커버리지 관리**: 단순 최저가 정렬(`baseFee ASC`)을 대체하는 가중치 스코어링 엔진(**요금 절감 효율 45% + 데이터 충족도 40% + 음성 통화 충족도 15%**) 도입 및 풀스택 테스트 커버리지(종합 92.1% / 89개 테스트) 달성.
- **Phase 21 - k6 VU 50 부하 테스트 및 쿼리·캐싱 성능 최적화**: 동시 사용자 50명(`k6`) 부하 검증 후 Prisma 중첩 생성 단일 쿼리화, `CacheModule`(`ioredis` + 인메모리 TTL 폴백), `sessionId` 인덱스 적용으로 전체 평균 응답 시간 **-42.0%(`5.53ms → 3.21ms`)**, 조회 API `p(95)` **-64~68%(`6.67~7.58ms → 2.19~2.72ms`)** 단축.
- **Phase 22 (1단계) - 컨텍스트 기반 동적 가중치 엔진**: 사용자 입력 조건에 따라 `COST_SAVING`(60/25/15), `DATA_HEAVY`(25/60/15), `VOICE_HEAVY`(30/25/45), `BALANCED`(45/40/15) 프로파일을 자동 전환하도록 고도화 (백엔드 11 스위트 / 60 테스트 PASS).
- **AI 응답 정량 Eval · 환각 제거 및 최신 모델 전환**: 20개 시나리오 실측 Eval 기반 전처리 정규화·프롬프트 가드레일·최신 모델(`gemini-flash-lite-latest` 주 모델 + `gemini-flash-latest` 폴백) 적용으로 **JSON 파싱 100.00% 유지**, **환각률 `23.53% → 0.00%`(-23.53%p)**, **평균 응답 지연 `5,062ms → 1,155ms`(-77.18%)**, **`p95` `9,704ms → 1,808ms`(-81.37%)** 달성 ([상세 리포트](antigravity/ai_eval_report.md)).
- **Playwright E2E · 접근성(`@axe-core/playwright`) · 시각 회귀 & AI 에이전트 QA 하네스**: `page.route()` 모킹 기반 핵심 플로우·폴백 UI E2E, `@axe-core/playwright` 접근성 자동 검사(위반 0건), Docker Linux 기준 스냅샷(`toHaveScreenshot`) 시각 회귀 체크를 구축하고 GitHub Actions CI(`ci.yml`) 및 [AGENTS.md](AGENTS.md) 하네스 규칙과 연결.

---

## 🏗️ 시스템 아키텍처 개요 (Architecture)

본 프로젝트는 **Turborepo 모노레포(Monorepo)** 구조로 패키지와 애플리케이션이 효율적으로 관리됩니다.

### 💡 기술 스택 선정 및 설계 배경 (Why Next.js + NestJS?)

Project YOGI는 불특정 다수의 일반 소비자가 검색을 통해 유입되는 **B2C 비회원제 알뜰폰 추천 서비스**입니다. 이에 따라 **검색 엔진 최적화(SEO)**와 **비즈니스/AI 파이프라인의 안정적 분리**를 핵심 기준으로 아키텍처를 설계했습니다.

- **Next.js (App Router · SSR/RSC) — SEO 및 초기 진입 경험 극대화**
  - CSR(SPA) 구조는 초기 HTML이 비어 있어(`#root`) 검색 엔진 크롤러의 인덱싱과 소셜 공유(OG 태그)에 불리합니다.
  - 이를 해결하기 위해 Next.js App Router의 **SSR(Server-Side Rendering)** 및 **RSC(React Server Components)**를 적용하여, 초기 진입 페이지([`page.tsx`](apps/frontend/src/app/page.tsx))의 메타데이터와 초기 HTML 마크업을 서버에서 완성해 즉시 내려주도록 설계하고, 인터랙션이 필요한 폼·결과 영역만 클라이언트 컴포넌트로 분리했습니다.
  - [`layout.tsx`](apps/frontend/src/app/layout.tsx)의 Next.js `Metadata` API(title, description, keywords, Open Graph, Twitter Card)와 [`robots.ts`](apps/frontend/src/app/robots.ts), [`sitemap.ts`](apps/frontend/src/app/sitemap.ts)를 통해 검색 엔진 크롤링 및 색인 효율을 확보했습니다.
- **NestJS — 도메인 로직 및 AI/데이터 파이프라인 분리**
  - Next.js 서버가 렌더링과 SEO 계층에 집중할 수 있도록, 무거운 백엔드 책임(우체국 알뜰폰 데이터 수집·정규화, 다차원 정량 스코어링, PostgreSQL/Prisma 트랜잭션, Gemini AI 비동기 요약 파이프라인)은 모듈러 아키텍처를 갖춘 **NestJS**로 분리했습니다.
  - 프론트엔드와 백엔드를 분리하면서도 `packages/shared-types`를 통해 DTO/타입을 공유하여 API 계약 일관성을 유지합니다.

```mermaid
graph LR
    A[Frontend: apps/frontend] -->|API Call: /api/v1/recommendations| B[Backend: apps/backend]
    B --> C[(PostgreSQL / Prisma)]
    B -->|Ingest / Scrape| D[우체국 알뜰폰 API / Web]
    B -->|Two-Track Evaluation| E[Google Gemini AI]
    F[packages/shared-types] -.-> A
    F[packages/shared-types] -.-> B
```

### 디렉터리 구조
```text
project_yogi/
├── apps/
│   ├── frontend/              # Next.js 클라이언트 및 UI 로직 (포트 3001)
│   │   └── e2e/               # Playwright E2E · 접근성 · 시각 회귀 테스트
│   └── backend/               # NestJS 서버, AI 파이프라인 및 크롤러 (포트 3002)
├── packages/
│   ├── shared-types/          # 프론트/백엔드 공유 DTO 및 타입 정의
│   ├── eslint-config/         # 프로젝트 전역 공유 ESLint 규칙
│   └── typescript-config/     # 공유 TypeScript configuration
├── .github/workflows/         # CI/CD 자동화 워크플로우 (ci.yml, cd.yml)
├── AGENTS.md                  # AI 에이전트 UI/프론트엔드 검증 하네스 규칙
├── docker-compose.yml         # 멀티 컨테이너 로컬/CI 오케스트레이션
├── turbo.json                 # Turborepo 빌드 & 캐싱 설정
└── antigravity/               # 프로젝트 코어 AI 에이전트 지침 및 프롬프트
    ├── orchestration_master.md# 프로젝트 마일스톤 및 마스터 체크리스트
    ├── frontend_instructions.md# 프론트엔드 룰셋
    ├── backend_instructions.md # 백엔드 룰셋
    ├── harness.yaml           # CI/CD 및 파이프라인 검증 룰셋
    └── prompts/               # AI (Gemini) 프롬프트 템플릿 마크다운 파일
```

---

## 🚀 시작하기 (Getting Started)

### 1. 사전 요구 사항 (Prerequisites)
- Node.js v20 이상
- Docker 및 Docker Compose (컨테이너 실행 시)
- PostgreSQL (로컬 또는 Docker 컨테이너)
- Google Gemini API Key

### 2. 프로젝트 설치
```bash
# 모노레포 전역 의존성 설치
npm install
```

### 3. 개발 서버 실행 (Turborepo)
```bash
# 백엔드(3002) & 프론트엔드(3001) 동시 실행
npm run dev
```

### 4. 빌드 및 테스트 (Turborepo)
```bash
# 전체 워크스페이스 병렬 빌드
npm run build

# Vitest 및 Supertest 전체 테스트 실행
npm run test

# 프론트엔드 Playwright E2E · 접근성 테스트 실행
npm run test:e2e -w frontend

# 전역 코드 린팅
npm run lint
```

### 5. Docker Compose로 전체 스택 실행
```bash
# PostgreSQL DB + 백엔드 + 프론트엔드 자동 구동
docker compose up --build
```

---

## 📡 API 엔드포인트 핵심 명세

비회원 다형성 세션 처리를 위해 프론트엔드는 항상 `X-Session-ID` 헤더를 전송하여 익명 사용자를 식별합니다.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/recommendations` | 사용자 진단(현재 요금제·사용량, 희망 조건) 접수 및 다형성 세션 생성 (`input_id` 발급) |
| `GET` | `/api/v1/recommendations/:input_id` | **[Track 1]** 컨텍스트 기반 동적 가중치 스코어링(기본 45%·40%·15% / 절약·데이터·통화 우선 자동 전환)을 통한 최적 TOP 3 요금제 및 예상 절감액 즉시 반환 |
| `GET` | `/api/v1/recommendations/:input_id/summary` | **[Track 2]** 선정된 TOP 3 요금제에 대한 Gemini AI 개인화 추천 사유 비동기 페칭 |
| `GET` | `/api/v1/recommendations/:input_id/more` | 기존 추천 요금제(`excluded_ids`)를 제외한 차순위 스코어링 요금제(4위~8위) 비동기 페칭 |

---

## 🧪 테스트 및 커버리지 관리 (Testing & Coverage)

Project YOGI는 높은 품질 보증을 위해 **Vitest**, **React Testing Library**, **Supertest**를 결합한 풀스택 자동화 테스트와 **v8 기반 테스트 커버리지 관리**를 수행합니다. 불필요한 보일러플레이트(`*.module.ts`, `main.ts` 등)를 측정 모수에서 분리하고, 핵심 비즈니스 로직과 엣지 케이스(무제한 값 정규화, 결측치 방어, 외부 API 장애 복원력 등)를 집중 검증합니다.

| 영역 | Test Suites / Tests | % Stmts | % Branch | % Funcs | % Lines |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Backend (`apps/backend`)** | 10 passed / **56 passed** | **96.73%** | **85.96%** | **98.14%** | **97.08%** |
| **Frontend (`apps/frontend`)** | 8 passed / **33 passed** | **87.38%** | **71.80%** | **78.33%** | **89.63%** |
| **종합 평균** | **18 passed / 89 passed** | **92.06%** | **78.88%** | **88.24%** | **93.36%** |

```bash
# 전체 모노레포 단위 및 시나리오 테스트 실행
npm run test

# 백엔드 / 프론트엔드 v8 테스트 커버리지 리포트 확인
cd apps/backend && npm run test:cov
cd apps/frontend && npx vitest run --coverage
```

### 🎭 Playwright E2E · 접근성 · 시각 회귀 테스트 (`apps/frontend/e2e`)
GitHub Actions CI 환경(`ubuntu-latest`)에서 백엔드/외부 AI API에 의존하지 않고 결정적으로 동작하도록 `page.route()` 기반 네트워크 모킹을 적용했습니다. 또한 [AGENTS.md](AGENTS.md)를 통해 UI 수정 시 Playwright E2E 및 접근성 검사 통과를 AI 에이전트 작업 완료 조건으로 강제합니다.

- **핵심 플로우 검증**: 진단 입력 → Top 3 결과 카드 렌더링 및 비동기 AI 사유(`/summary`) 로딩 전환 확인
- **폴백 UI 검증**: 진단 생성(`POST`) 실패 시 폼 에러 배너 및 재시도 상태, 결과 조회(`GET`) 실패 및 AI 요약 지연/실패 시 폴백 UI 노출 확인
- **접근성 자동 검사 (`@axe-core/playwright`)**: 결과 페이지 기준 `AxeBuilder` 자동 스캔 위반 **0건** 검증 (`label`, `select-name`, `role-img-alt`, `heading-order`, `region` 보완)
- **시각 회귀 체크 (`toHaveScreenshot`)**: `#step-recommendation` 영역을 Linux Playwright 컨테이너(`mcr.microsoft.com/playwright:v1.66.1-noble`) 기준 스냅샷(`*-linux.png`)과 비교 (`animations: 'disabled'`, `maxDiffPixelRatio: 0.02`; Windows 로컬 실행 시 자동 skip)

```bash
# 프론트엔드 E2E + 접근성 테스트 실행 (로컬)
npm run test:e2e -w frontend

# 의도적인 UI 변경 시 Linux 기준 스냅샷 갱신 (Docker 필요)
docker run --rm -e CI=true -v "${PWD}:/work" -v yogi_linux_node_modules:/work/node_modules -w /work mcr.microsoft.com/playwright:v1.66.1-noble bash -c "npm ci --ignore-scripts && cd /work/apps/frontend && npx next build && npx playwright test -g '시각 회귀' --update-snapshots"
```

### ⚡ 부하 테스트 및 성능 최적화 (k6 · 50 VUs)
`k6 v2.4.0` 기반 동시 사용자 50명(`35s`, ~`332 req/s`) 부하 테스트를 통해 병목을 측정하고, 세션 생성 단일 쿼리화 및 Redis(`ioredis` + 인메모리 폴백) 캐싱 계층을 적용해 성능을 개선했습니다.

| 지표 | Before | After | 개선율 |
| :--- | :---: | :---: | :---: |
| **에러율 (`http_req_failed`)** | `0.00%` | `0.00%` | 유지 |
| **전체 평균 응답 시간 (`avg`)** | `5.53ms` | **`3.21ms`** | **-42.0%** |
| **`POST /recommendations` `p(95)`** | `14.75ms` | **`12.07ms`** | **-18.2%** |
| **`GET /recommendations/:id` `p(95)`** | `6.84ms` | **`2.20ms`** | **-67.8%** |
| **`GET /recommendations/:id/more` `p(95)`** | `6.67ms` | **`2.19ms`** | **-67.2%** |
| **`GET /recommendations/:id/summary` `p(95)`** | `7.58ms` | **`2.72ms`** | **-64.1%** |

### 🎯 투트랙(Two-Track) AI 토큰·비용 최적화 실측 (`gemini-2.5-flash`)
초기 추천(Track 1)과 추가 조회(`/more`)를 정량 스코어링으로 분리하고, Track 2(`/summary`)에는 선정된 Top 3의 핵심 5개 필드만 전달하도록 경량화한 결과를 `gemini-2.5-flash`(`temperature: 0`, JSON 출력) 기준 `countTokens` 및 `usageMetadata`로 실측 비교했습니다.

| 측정 시나리오 | 입력 토큰 | 출력 토큰 | 총 토큰 | 투트랙 대비 절감률 |
| :--- | :---: | :---: | :---: | :---: |
| **Before (Phase 13 전)**: 10개 후보 초기 추천 | `1,789` | `456` | `2,245` | **-64.8%** (`2,245 → 791`) |
| **Before (투트랙 직전)**: 5개 후보 초기 추천 | `1,098` | `456` | `1,554` | **-49.1%** (`1,554 → 791`) |
| **Before (투트랙 직전)**: `/more` 5개 추가 추천 | `1,092` | `637` | `1,729` | LLM 호출 제거 (**`0` tokens**) |
| **After (투트랙 현행)**: `/summary` Top 3 요약 | **`598`** | **`193`** | **`791`** | **기준** (재조회 시 캐시 히트 `0`) |

- **`/more` 포함 1세션 흐름 기준**: `3,974 → 791 tokens` (**-80.1%**, vs 10개+`/more`), `3,283 → 791 tokens` (**-75.9%**, vs 5개+`/more`)
- **단가 비중이 높은 출력 토큰**: 단일 호출 기준 **`456 → 193` (-57.7%)**, `/more` 포함 기준 **`1,093 → 193` (-82.3%)** 절감

### 🤖 AI 응답 정량 평가(Eval) · 환각률 및 지연 최적화
`/summary` 파이프라인(`recommendation_summary_v1.md`)을 20개 시나리오(`PLAN_AND_DEMAND`, `DEMAND_ONLY`, `UNLIMITED_SENTINEL`, `EDGE_CASE`)로 실측 평가하고, 센티넬(`9999`/`-1`) 정규화·미확인 스펙 비교 금지·절감액 산술/통신사 망 일반화 방지·최신 모델(`gemini-flash-lite-latest` + `gemini-flash-latest` 폴백) 전환을 단계적으로 적용했습니다. ([전체 Eval 리포트](antigravity/ai_eval_report.md))

| 지표 (N = 20) | v1 (초기 `2.5-flash`) | v3 (프롬프트·재시도 완성) | v4 (최신 `flash-lite-latest`) | 개선 폭 (v1 → v4) |
| :--- | :---: | :---: | :---: | :---: |
| **JSON 파싱 성공률 (HTTP 200 기준)** | 100.00% (17/17) | 100.00% (20/20) | **100.00% (18/18)** | 유지 (`100%`) |
| **환각률 (Hallucination Rate)** | 23.53% (4/17) | **0.00% (0/20)** | **0.00% (0/18)** | **-23.53%p (완전 제거)** |
| **성공 응답 평균 지연 (`avg`)** | `5,062ms` | `5,327ms` | **`1,155ms`** | **-77.18% (`-3,907ms`)** |
| **성공 응답 `p95` 지연** | `9,704ms` | `18,267ms` | **`1,808ms`** | **-81.37% (`-7,896ms`)** |
| **`harness.yaml` (`2,000ms`) 초과율** | 76.47% (13/17) | 60.00% (12/20) | **0.00% (0/18)** | **-76.47%p (100% 충족)** |

> **Tip:** 백엔드 테스트는 `antigravity/mocks/` 폴더의 결함 데이터를 활용하여 우체국 알뜰폰 API 호출 실패 시 지수 백오프(Exponential Backoff) 및 자가 치유(Self-healing) 로직, 그리고 DB 격리 E2E 시나리오가 정상 작동하는지를 포함해 검증합니다.

---

## 🛠️ 트러블슈팅 (Troubleshooting)

프로젝트 개발 및 테스트 과정에서 발생한 주요 문제들과 해결 방안입니다. 전체 내역은 `antigravity/troubleshooting.md`에서 확인할 수 있습니다.

<details>
<summary><b>1. 아코디언 애니메이션과 Scroll-Driven 동기화 이슈</b></summary>
- <b>문제</b>: 로딩 지연이 없는 경우 아코디언이 처음부터 열린 상태로 마운트되어 트랜지션이 발생하지 않고, ResizeObserver 스크롤 추적 로직이 미작동.<br/>
- <b>해결</b>: 마운트 직후 `setTimeout`(50ms)을 주어 브라우저가 강제로 0fr -> 1fr 트랜지션을 그리도록 유도하여 해결.
</details>

<details>
<summary><b>2. 잘못된 UUID 파라미터로 인한 500 에러</b></summary>
- <b>문제</b>: 폼 제출 직후 라우팅 시 `input_id=undefined`가 넘어가 백엔드 Prisma 예외 발생.<br/>
- <b>해결</b>: 백엔드 파라미터에 `ParseUUIDPipe({ version: '4' })` 부착하여 400 에러로 방어 및 프론트엔드 라우팅 조건문 강화.
</details>

<details>
<summary><b>3. JSDOM 환경 Chart.js 및 ResizeObserver 에러 (Vitest)</b></summary>
- <b>문제</b>: `vitest` 실행 시 실제 브라우저가 아니라 Canvas API와 ResizeObserver 지원이 안되어 에러 발생 및 DOM 오염 누적.<br/>
- <b>해결</b>: `vitest.setup.ts`에 `react-chartjs-2`를 Mocking 처리하고 `ResizeObserver` 더미 클래스 할당. `afterEach(cleanup)`을 통해 DOM 격리 보장.
</details>

<details>
<summary><b>4. Next.js Error Overlay 강제 노출 현상</b></summary>
- <b>문제</b>: 503 에러를 catch하여 UI 배너를 띄웠으나, Next.js 개발 모드의 Error Overlay가 강제로 화면을 덮음.<br/>
- <b>해결</b>: catch 블록 내부의 `console.error(err)` 라인을 제거하여 프레임워크가 가로채지 않고 정상적인 UI 배너만 렌더링되도록 수정.
</details>

<details>
<summary><b>5. CSS Grid 요소 호버 시 테두리 잘림 현상</b></summary>
- <b>문제</b>: 요금제 카드 호버 확대 시(`scale-[1.02]`), 부모 요소의 `overflow-hidden` 때문에 가장자리가 칼로 자른 듯 잘림.<br/>
- <b>해결</b>: 바깥쪽 레이아웃 패딩(`px-4`)을 안쪽 컨테이너로 이동하여 카드 팽창을 위한 '안전 구역(Safe Zone)'을 확보하고 상하 패딩과 `z-index`를 보강하여 완벽 해결.
</details>

<details>
<summary><b>6. 단순 최저가 정렬(baseFee ASC)로 인한 고용량 데이터 사용자 추천 왜곡 해결</b></summary>
- <b>문제</b>: 후보 요금제를 단순 기본료 오름차순으로만 정렬하여 월 50GB 이상 사용하는 헤비 유저에게도 월 2,000~3,000원짜리 소량 데이터(1GB) 요금제가 1순위로 추천되는 도메인 정합성 한계 발견.<br/>
- <b>해결</b>: 요금 절감 효율(45%) + 데이터 제공량 충족도(40%) + 음성 통화량 충족도(15%)를 종합 평가하는 가중치 기반 다차원 정량 스코어링 엔진(`calculatePlanScore`)을 구현하고, 데이터 미달 후보에 비선형 페널티(`(planData / targetData)^1.5`)를 부여하여 `<100ms` 응답 속도와 추천 정합성을 동시에 확보.
</details>

<details>
<summary><b>7. AI 요약 프롬프트 환각(센티넬·과일반화) 제거 및 최신 모델 전환·지연 최적화</b></summary>
- <b>문제</b>: 20개 시나리오 실측 Eval 결과 JSON 파싱률은 100%였으나 환각률 `23.53%`(내부 센티넬 `9999` 노출, 미전달 스펙 비교 단정, 절감액 산술 혼동, 2개 후보 시 3번 줄 과일반화)와 구형 `gemini-2.5-flash`의 높은 응답 지연(`avg 5,062ms`, `p95 9,704ms`) 확인.<br/>
- <b>해결</b>: `formatAllowance` 센티넬 정규화, 사용자 데이터·통화량 컨텍스트 주입 및 프롬프트 가드레일 보강, `gemini-flash-lite-latest`(`gemini-flash-latest` 폴백) 전환으로 <b>환각률 `0.00%`(-23.53%p)</b>, <b>평균 지연 `1,155ms`(-77.18%)</b>, <b>`2,000ms` 임계치 초과율 `0.00%`</b> 달성.
</details>
