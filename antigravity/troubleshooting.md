# 🛠️ Trouble & Shooting Log

이 문서는 프로젝트 진행 중 발생한 주요 문제(Trouble)와 해결 과정(Shooting)을 기록하는 아카이브입니다.
추후 유사한 문제가 발생했을 때 신속하게 대응하기 위해 작성됩니다.

---

## 1. 아코디언 애니메이션과 Scroll-Driven 동기화 이슈
- **문제 발생**: 목업 데이터와 같이 로딩 지연이 아예 없는(0초) 경우, 아코디언이 처음부터 `isOpen=true` 상태로 마운트되어 크기 변화 애니메이션(0fr -> 1fr)이 발생하지 않음. 이로 인해 `ResizeObserver` 기반의 스크롤 추적 로직이 작동하지 않는 현상 발생.
- **해결 방안**: 
  - `AccordionReveal` 컴포넌트의 내부 상태 `isExpanding`을 항상 `false`로 초기화.
  - 마운트 직후 `useEffect` 내에서 `setTimeout`을 통해 약간의 지연(50ms) 후 `isExpanding`을 `true`로 전환하여, 브라우저가 강제로 0fr에서 1fr로 트랜지션 애니메이션을 그리도록 유도함.

## 2. JSDOM 환경에서의 Chart.js 렌더링 에러 (Unit Test)
- **문제 발생**: 프론트엔드 통합 테스트(`vitest`) 실행 중 `RecommendationList` 컴포넌트에서 `TypeError: Cannot read properties of null (reading 'ownerDocument')` 에러 발생.
- **원인**: 테스트 환경인 `JSDOM`은 실제 브라우저가 아니므로 Canvas API(`HTMLCanvasElement`)를 완벽히 지원하지 못함. 아코디언이 열리면서 내부의 Chart.js 컴포넌트가 마운트될 때 에러를 뿜음.
- **해결 방안**: 
  - `vitest.setup.ts`에 `react-chartjs-2` 모듈을 전역으로 Mocking 처리(`vi.mock`)하여, 테스트 시에는 더미(null) 컴포넌트를 렌더링하도록 수정함으로써 에러 회피 및 테스트 100% 통과 달성.

## 3. E2E 테스트 오타로 인한 404 에러 (Backend)
- **문제 발생**: 백엔드 E2E 테스트(`recommendations.e2e-spec.ts` 등) 실행 시 201 Created를 기대했으나 404 Not Found가 반환됨.
- **원인**: 과거 테스트 코드 작성 시 API 엔드포인트에 오타(`/api/v1/recommandations`)가 포함되어 있었음.
- **해결 방안**: 테스트 코드 내의 모든 `recommandations` 문자열을 올바른 철자인 `recommendations`로 일괄 치환하여 100% 테스트 통과(23/23) 달성.

## 4. 잘못된 UUID 파라미터로 인한 500 Internal Server Error
- **문제 발생**: 폼 제출 직후 프론트엔드 라우팅 시 백엔드 추천 API에서 500 내부 서버 오류 발생.
- **원인**: 폼 제출 응답 구조의 변경이나 타이밍 문제로 `input_id`가 할당되지 않은 채 라우팅이 되어, 주소창에 `?input_id=undefined`라는 문자열 리터럴이 들어감. 이를 받은 백엔드 Prisma 엔진이 `"undefined"`를 파싱하려다 UUID 형식이 아니라며 예외를 발생시킴.
- **해결 방안**: 
  - 백엔드: NestJS 컨트롤러 파라미터에 `ParseUUIDPipe({ version: '4' })`를 부착하여 잘못된 요청을 400 Bad Request로 안전하게 방어.
  - 프론트엔드: `RecommendationContentClient` 내부에서 `inputId === 'undefined'`일 때 API 호출을 차단하도록 조건문 강화.

## 5. Next.js 로컬 이미지 Cache-Busting 런타임 에러
- **문제 발생**: 텍스트 통신사 로고를 실제 이미지로 교체하는 과정에서 브라우저 캐시를 회피하기 위해 `<Image src="/brand_logo/KT.jpg?v=2" />` 처럼 쿼리 스트링을 붙였더니 런타임 에러 발생.
- **원인**: Next.js 14+의 `<Image>` 컴포넌트는 `next.config`의 `images.localPatterns`에 명시적으로 허용되지 않은 쿼리 파라미터가 포함된 로컬 에셋의 렌더링을 보안 및 최적화 이슈로 강력하게 차단함.
- **해결 방안**: 꼼수를 쓰는 대신 원본 파일 자체를 `.png`로 교체 저장하여 파일 확장자를 변경, 브라우저가 자연스럽게 새 파일로 인식하고 정상 캐싱하도록 조치함.

## 6. TypeScript Type Error: Cannot find name 'vi'
- **문제 발생**: 프론트엔드 타입 체크 시 `vitest.setup.ts` 파일에서 `Cannot find name 'vi'` 타입 에러 발생으로 인한 빌드 실패.
- **원인**: `vi` 객체가 전역(Global) 네임스페이스에 선언되어 있지 않아 TypeScript 컴파일러가 인식하지 못함.
- **해결 방안**: `vitest.setup.ts` 파일 최상단에 `import { vi } from 'vitest';` 모듈 임포트 구문을 명시적으로 추가하여 타입 에러 해결.

## 7. Mock 반환 타입 불일치로 인한 TypeScript 에러 (TS2345)
- **문제 발생**: 프론트엔드 타입 체크(`tsc --noEmit`) 시 `DiagnosticForm.spec.tsx`에서 `Argument of type '{ id: string; }' is not assignable to parameter of type 'SessionResponseDto'.` 에러 발생.
- **원인**: 백엔드 API 스펙이 변경되어 `SessionResponseDto`의 필수 속성이 `sessionId`, `inputId` 등으로 바뀌었으나, 테스트 코드의 Mock 반환값은 과거 스펙(`id`)을 유지하고 있어 타입 불일치가 발생함.
- **해결 방안**: `DiagnosticForm.spec.tsx`에서 `vi.mocked(yogiApi.createSession).mockResolvedValueOnce`의 반환 객체를 `{ sessionId: 'test-session-id', inputId: 'test-input-id' }` 형식으로 수정하여 타입 에러 해결.

## 8. Vitest 환경에서의 DOM 오염(State Leak) 및 ResizeObserver 에러
- **문제 발생**: 프론트엔드 테스트 코드(`DiagnosticForm.spec.tsx`, `OptionCard.spec.tsx` 등) 실행 시 `TestingLibraryElementError: Found multiple elements` 에러 및 `ReferenceError: ResizeObserver is not defined` 에러 발생.
- **원인**: 
  - `JSDOM` 환경에서 각 테스트 실행 후 렌더링된 DOM 요소가 자동으로 정리(Cleanup)되지 않아 이전 테스트의 컴포넌트가 누적됨.
  - `JSDOM`에 `ResizeObserver` API가 내장되어 있지 않아, 이를 사용하는 컴포넌트가 렌더링될 때 런타임 에러를 뿜음.
- **해결 방안**: 
  - 각 테스트 파일 및 `vitest.setup.ts`에 `@testing-library/react`의 `cleanup` 함수를 가져와 `afterEach(cleanup)`을 적용하여 테스트 간 DOM 격리를 보장함.
  - `globalThis.ResizeObserver`에 빈 더미(Mock) 클래스를 할당하여 `ResizeObserver` 참조 에러를 우회함.

## 9. 테스트 커버리지 대폭 상향 (Test Coverage Increase)
- **문제 발생**: 사용자로부터 테스트 커버리지를 상향하라는 요청을 받음 (초기 커버리지 59.4%).
- **해결 방안**:
  - 백엔드: `fs` 모듈 Mocking 이슈를 파일 최상단 `vi.mock('fs')`로 해결하고, `RecommendationsService`와 `TelemetryService`에 외부 API 호출 에러, 예외 처리, Fallback 응답 로직에 대한 테스트 케이스 추가.
  - 프론트엔드: `DiagnosticForm.spec.tsx`에서 API 에러 발생 시의 동작 및 숨겨진(unlimited) 체크박스 해제 동작을 테스트.
  - 결과적으로 프로젝트 전체 테스트 커버리지를 74.75%까지 향상시키고 모든 에러를 해결함.

## 10. Next.js (Turbopack) Error Overlay 강제 노출 현상
- **문제 발생**: 프론트엔드에서 503 에러를 catch하여 UI에 정상적인 에러 배너를 띄웠음에도, 개발(Dev) 모드에서 Next.js의 전체 화면 에러 오버레이가 강제로 나타남.
- **원인**: Next.js (App Router/Turbopack) 환경에서는 컴포넌트 내에 `console.error(err)`가 존재하면, 예외 처리를 했더라도 개발자 편의를 위해 Error Overlay가 이를 가로채서 강제 렌더링함.
- **해결 방안**: catch 블록 내부의 `console.error(err)` 라인을 제거하여, 예외가 콘솔 에러 스트림을 타지 않고 UI 렌더링(에러 배너 노출)만 정상적으로 수행하도록 조치함.

## 11. CSS Grid 요소 호버 시 overflow-hidden 에 의한 테두리 짤림 현상
- **문제 발생**: Grid 레이아웃에 배치된 추천 요금제 카드를 호버할 때 카드 크기가 확대(`scale-[1.02]`)되고 그림자가 퍼지는데, Grid의 양 끝단에 위치한 1번과 3번 카드의 가장자리가 칼로 자른 듯 짤림.
- **원인**: 카드들의 부모 요소(`AccordionReveal`)가 애니메이션을 위해 `overflow-hidden`을 갖고 있었음. 전체 화면 여백을 주기 위해 `AccordionReveal` '바깥'에 좌우 패딩(`px-4`)을 준 상태라, 카드가 팽창할 때 `AccordionReveal`의 경계선(Grid의 경계선)을 뚫고 나가면서 `overflow-hidden`에 의해 강제 클리핑됨.
- **해결 방안**: 
  - `AccordionReveal` 바깥에 있던 레이아웃 패딩(`px-4`)을 `AccordionReveal` 안쪽 컨테이너로 이동.
  - 이로써 화면에 보이는 전체 핏(폭, 여백 등)은 동일하게 유지하면서, `AccordionReveal` 내부에 카드가 마음껏 팽창할 수 있는 '안전 구역(Safe Zone)'이 형성되어 짤림 현상이 완벽히 근절됨.
  - 카드의 상하 팽창 시 잘림을 막기 위해 상하 패딩(`pt-6`, `pb-12`)도 넉넉히 부여하고 형제 요소 간 가림 현상은 `z-10`으로 방어함.

## 12. 통신망 필터링 로직에서 발생한 부분 문자열 매칭(Substring Matching) 버그
- **문제 발생**: 프론트엔드 요금제 추천 리스트에서 'KT망' 필터 버튼을 클릭했는데도 불구하고 SKT망 요금제들이 필터링되지 않고 화면에 섞여 나오는 현상이 발생함.
- **원인**: 
  - 통신망 필터링 로직에 자바스크립트의 `.includes()` 메서드를 사용하여 단순히 문자열 포함 여부만 검사했음.
  - 문제는 'SKT망'이라는 텍스트 안에도 'KT'라는 문자열이 포함되어 있어서(`'S' + 'KT' + '망'`), `'SKT망'.includes('KT')`가 `true`로 평가됨. 결과적으로 KT망 필터를 적용해도 SKT망 요금제까지 통과해 버리는 엣지 케이스 버그 발생.
- **해결 방안**: 
  - 단위 테스트(`RecommendationList.spec.tsx`) 작성 과정에서 해당 엣지 케이스를 테스트하던 중 발견함.
  - 필터링 로직을 수정하여, KT망 필터 선택 시 `baseNetwork.includes('KT') && !baseNetwork.includes('SKT')`와 같이 명시적으로 SKT가 포함된 경우를 배제하도록 조건을 엄격하게 개선하여 이슈 완벽 해결.

## 13. 단순 최저가 정렬(`baseFee ASC`)로 인한 고용량 데이터 사용자 추천 왜곡 문제
- **문제 발생**: Track 1(`getRecommendationsData`)에서 예산(`maxFee`) 이하 후보 요금제를 단순 기본료 오름차순(`orderBy: { baseFee: 'asc' }`)으로 상위 3개만 추출하다 보니, 월 50GB 이상 데이터를 사용하는 유저에게도 월 2,000~3,000원짜리 초저가 소량 데이터(500MB~1GB) 요금제가 1순위로 추천되는 도메인 정합성 문제 발견.
- **원인**: `UserPlan`에 저장된 기존 데이터 사용량(`dataAllowanceGb`) 및 통화량(`voiceAllowanceMin`)이 후보 요금제 랭킹 산정에 반영되지 않고 DB 정렬에만 의존함.
- **해결 방안**:
  - `RecommendationsService`에 **가중치 기반 다차원 정량 스코어링 엔진(`calculatePlanScore`)**을 도입하여 **요금 절감 효율(45%) + 데이터 제공량 충족도(40%) + 음성 통화량 충족도(15%)** 총점(100점 만점) 기반으로 후보군을 랭킹화함.
  - 특히 기존 데이터 사용량 대비 후보 요금제의 데이터가 부족할 경우 비선형 페널티(`(planData / targetData)^1.5`)를 부여하고, 무제한 값(`-1`, `9999`)은 상한선(150GB, 1000분)으로 정규화하여 `< 100ms` 응답 속도를 유지하면서도 사용자 사용 패턴에 부합하는 최적의 Top 3 요금제를 도출하도록 개선함.

## 14. 로컬 DB 미구동 환경에서의 E2E 테스트(`app.e2e-spec.ts`, `sessions.e2e-spec.ts`) 연결 실패
- **문제 발생**: 로컬 PostgreSQL(`localhost:5432`)이 꺼져 있는 격리 환경에서 `npm run test` 실행 시 `app.e2e-spec.ts`와 `sessions.e2e-spec.ts`에서 `PrismaClientInitializationError` 발생.
- **원인**: `recommendations.e2e-spec.ts`는 `.overrideProvider(PrismaService)`로 DB 격리 Mocking이 적용되어 있었으나, 초기 작성된 두 E2E 파일에는 `PrismaService` 오버라이드가 누락되어 `onModuleInit()` 시 실제 DB 연결을 시도함.
- **해결 방안**: `backend_instructions.md` 4번(네트워크/인프라 격리 테스트 규칙)에 의거하여 `app.e2e-spec.ts` 및 `sessions.e2e-spec.ts`에도 인메모리 `PrismaService` Mocking을 적용, 외부 DB 의존성 없이 전체 10개 테스트 파일(51개 테스트)이 100% 통과하도록 개선함.

## 15. k6 VU 50 부하 테스트 기반 DB 왕복 병목·중복 조회 최적화 및 E2E Mock 보강 (Phase 21)
- **문제 발생**: `k6` VU 50 부하 테스트(`330 req/s`) 실행 결과 HTTP 에러는 `0.00%`였으나, `POST /api/v1/recommendations`의 `p(95)`가 `14.75ms`로 조회 API 대비 2배 이상 높았고, 결과 조회 3종(`GET /:input_id`, `/more`, `/summary`)에서 최대 꼬리 지연(`max`)이 `40~58ms`까지 튀는 현상이 확인됨.
- **원인**:
  - `RecommendationsService.createSession`의 `$transaction` 내부에서 `inputSession.create` → `userPlan.create` → `userDemand.create` → `findUnique` 순으로 **4회 순차 DB 왕복**이 발생함.
  - 결과 페이지 진입 시 호출되는 3개 조회 API가 매번 `inputSession.findUnique`와 `plan.findMany` 전체 조회를 중복 실행하고 있었으며, `InputSession.sessionId` 컬럼에 인덱스가 없었음.
  - 또한 `createSession`을 단일 중첩 생성으로 리팩토링할 경우, 기존 E2E 테스트(`sessions.e2e-spec.ts`, `recommendations.e2e-spec.ts`)의 `mockPrismaService.inputSession`에 `create` Mock이 누락되어 호환 수정이 필요했음.
- **해결 방안**:
  - **트랜잭션 단일 쿼리화**: `createSession`을 Prisma `nested create` + `include` 단일 왕복 쿼리로 통합하고, 생성 직후 `session:${id}` 캐시를 워밍함 (`POST p(95)` `14.75ms → 12.07ms`, `-18.2%`).
  - **캐싱 계층 도입**: `CacheModule` / `CacheService`(`REDIS_URL` 설정 시 `ioredis`, 미설정 시 인메모리 TTL 폴백)를 도입해 `plans:active`(TTL 3600s), `session:${inputId}`(TTL 300s), 프로덕션 요약 `summary:${inputId}`(TTL 3600s)를 캐싱하고, `TelemetryService.handleDailyPipeline` 완료 시 캐시를 무효화하도록 연동 (`GET p(95)` `6.67~7.58ms → 2.19~2.72ms`, `max` `40~58ms → 5~8ms`, 전체 평균 `5.53ms → 3.21ms`).
  - **인덱스 및 테스트 보강**: `schema.prisma`의 `InputSession`에 `@@index([sessionId])`를 추가하고, `NODE_ENV=test` 시 캐시 바이패스 및 E2E `inputSession.create` Mock + `cache.service.spec.ts`를 추가해 전체 11개 스위트(58개 테스트) 100% 통과를 검증함.

## 16. 정적 휴리스틱 가중치의 컨텍스트 기반 동적 가중치 전환 (Phase 22 1단계)
- **문제 발생**: `calculatePlanScore`가 모든 사용자 입력에 동일한 고정 가중치(요금 절감 45% · 데이터 40% · 통화 15%)를 적용해, 대폭 요금 절감을 원하는 사용자나 고용량 데이터/장시간 통화 중심 사용자의 의도에 유연하게 대응하지 못하는 한계가 있었음.
- **원인**: `userPlan`과 `userDemand`에 담긴 예산 절감 폭 및 데이터·통화 요구 수준을 해석해 가중치를 분기하는 컨텍스트 추론 계층이 부재했음.
- **해결 방안**:
  - `RecommendationsService.resolveWeights(userPlan, demand)`를 추가해 입력 컨텍스트에 따라 `COST_SAVING`(60/25/15), `DATA_HEAVY`(25/60/15), `VOICE_HEAVY`(30/25/45), `BALANCED`(45/40/15) 프로파일을 동적 선택하도록 개선하고, `calculatePlanScore`가 정규화 점수(0~1) × 동적 가중치로 계산하도록 리팩토링함.
  - `recommendations.service.spec.ts`에 컨텍스트 프로파일 전환 및 절약 우선 랭킹 단위 테스트 2종을 추가해 전체 11개 스위트(60개 테스트) 100% PASS 및 `nest build` 성공을 확인함.
  - 클릭 피드백 수집·배치 보정(2단계) 및 A/B·Contextual Bandit(3단계) 로드맵은 `antigravity/plan/scoring_roadmap_phase22.md`에 기록함.

## 17. AI 요약 프롬프트 환각(센티넬·과일반화) 제거 및 최신 모델 전환·지연 최적화
- **문제 발생**: `RecommendationsService.getRecommendationSummary`의 실제 Gemini API 호출 기반 20개 시나리오 정량 Eval(`v1`) 결과, HTTP 200 응답의 JSON 파싱 성공률은 `100.00% (17/17)`였으나 **환각률 `23.53% (4/17)`**, End-to-End 성공률 `85.00% (17/20)`(타임아웃/`503` 3건), `harness.yaml` 지연 임계치(`2,000ms`) 초과율 **`76.47%` (`avg 5,062ms`, `p95 9,704ms`)**로 확인됨.
- **원인**:
  - **내부 센티넬 노출 (`5.88%`)**: DB 무제한 센티넬 값(`9999`, `-1`)을 그대로 프롬프트에 주입해 `"무제한(9999분)"`을 출력함.
  - **미전달 스펙 비교·산술 혼동 (`17.65%`)**: 사용자 현재 데이터·통화량을 프롬프트에 전달하지 않아 미확인 스펙 증가를 임의 단정하거나, 추천 요금제 가격을 절감액으로 오표기함.
  - **과일반화 (`v2` 1건, `5.88%`)**: 후보가 2개(`SKT망`+`KT망`)뿐인 경우에도 프롬프트가 3줄 출력을 강제해 3번 줄에서 `"모두 동일 통신사 망"`으로 잘못 일반화함.
  - **모델 병목**: 구형 `gemini-2.5-flash` 하드코딩으로 인해 응답 지연이 `5초` 안팎으로 길고 고부하 시 `503`·타임아웃이 발생함.
- **해결 방안**:
  - **전처리·프롬프트 보강**: `formatAllowance` 헬퍼로 `999 이상`/`-1`을 `"무제한"`으로 정규화하고, `user_data_allowance`·`user_voice_allowance` 주입 및 `recommendation_summary_v1.md`에 미확인 스펙 비교 금지·절감액 산술(`현재 통신비 - 추천 요금제 가격`) 엄수·후보 수 비례 넘버링·통신사 망 일반화 금지 규칙을 추가함.
  - **최신 모델 전환 및 폴백**: 하드코딩된 `'gemini-2.5-flash'`를 제거하고 `GEMINI_MODEL`(기본 `'gemini-flash-lite-latest'`) + 1회 재시도 폴백(`GEMINI_FALLBACK_MODEL`, 기본 `'gemini-flash-latest'`) 구조로 전환함.
- **정량 성과 (`v1 → v4`, 상세: `antigravity/ai_eval_report.md`)**:
  - **환각률**: `23.53% (4/17)` → `5.88% (1/17)` → **`0.00%` (`v3` 0/20, `v4` 0/18)**
  - **JSON 파싱 성공률 (HTTP 200 기준)**: **`100.00%`** 유지 (`v3` 20/20, `v4` 18/18)
  - **성공 응답 지연**: `avg 5,062ms → 1,155ms (-77.18%)`, `med 5,379ms → 1,115ms (-79.27%)`, `p95 9,704ms → 1,808ms (-81.37%)`, `2,000ms` 초과율 **`76.47% → 0.00%`**
  - **단위 테스트**: `recommendations.service.spec.ts` 18/18 통과 확인.

## 18. Playwright E2E · 접근성(`@axe-core/playwright`) · Docker Linux 시각 회귀 구축 및 환경 이슈 해결
- **문제 발생**:
  - Windows 비ASCII 경로(`바탕 화면/프로그래밍`)에서 Playwright `webServer`가 `next dev`(Turbopack)를 구동할 때 `Next.js package not found` 패닉이 발생함.
  - `page.route('**/api/v1/recommendations/${id}*')` 글롭 패턴에서 `*`가 `/`를 매칭하지 못해 `/summary` 하위 경로가 모킹을 우회, 미실행 백엔드(`localhost:3002`)로 프록시되며 `ECONNREFUSED`가 발생함.
  - `@axe-core/playwright` 자동 스캔 결과 결과 페이지에서 **5종 접근성 위반**(`label`, `select-name`, `role-img-alt`, `heading-order`, `region`)이 검출됨.
  - Windows 로컬과 GitHub Actions(`ubuntu-latest`) 간 폰트·렌더링 차이로 인해 `toHaveScreenshot()` 기준 스냅샷이 OS별로 달라지는 문제가 있음.
- **해결 방안**:
  - **서버 구동 & 라우트 모킹**: `playwright.config.ts`에서 로컬 개발 서버는 `next dev --webpack`, CI는 `next start`로 분기하고, `vitest.config.mts`에서 `e2e/**`를 제외함. `diagnosis.spec.ts`의 API 모킹은 `new RegExp('/api/v1/recommendations/...')` 정규식으로 교체해 `/summary` 요청까지 안정적으로 가로채도록 수정함.
  - **접근성 위반 5종 해소**: `DiagnosticForm.tsx`의 `<label>`–`<select>`/`<input>` `htmlFor`/`id` 연결, `ConcentricDonutChart.tsx` `<Doughnut>` `aria-label` 추가, `OptionCard.tsx`/`RecommendationCard.tsx` 제목 계층 `h3 → h2` 조정, `VerticalStepper.tsx`를 `<nav aria-label="진단 단계 이동">` 랜드마크로 변경해 `axe-core` 위반 **0건** 달성.
  - **Docker 기반 Linux 시각 회귀**: `mcr.microsoft.com/playwright:v1.66.1-noble` 컨테이너에 격리 볼륨(`yogi_linux_node_modules`)으로 Linux 의존성을 설치해 `recommendation-top3-chromium-linux.png` 기준 스냅샷을 생성하고, Windows 로컬 실행 시에는 `process.platform !== 'linux'` 조건으로 자동 skip되도록 구성해 CI(`5 passed`)와 로컬 개발 양쪽의 안정성을 확보함.