# Phase 22. 스코어링 엔진 고도화 계획 (2·3단계 로드맵)

> **선행 작업 (1단계 완료)**: `RecommendationsService.resolveWeights()`를 통해 입력 컨텍스트 기반 동적 가중치(`COST_SAVING` 60/25/15, `DATA_HEAVY` 25/60/15, `VOICE_HEAVY` 30/25/45, `BALANCED` 45/40/15) 적용 완료.

---

## 1. 2단계: 사용자 클릭·전환 로그 기반 가중치 보정 (Data-Driven Calibration)

### 목표
임의로 설정된 휴리스틱 가중치를 실제 사용자의 요금제 선택·가입 링크 클릭 데이터로 검증하고 주기적으로 자동 보정합니다.

### 구현 계획
1. **피드백 이벤트 스키마 추가 (`apps/backend/prisma/schema.prisma`)**
   - `RecommendationFeedback` 모델 신설 (`id`, `inputId` FK, `planId`, `rank`, `actionType`: `CARD_CLICK` | `SIGNUP_LINK_CLICK` | `LOAD_MORE`, `weightProfile`, `createdAt`).
2. **백엔드 이벤트 수집 API (`POST /api/v1/recommendations/:input_id/feedback`)**
   - `X-Session-ID` 검증 후 비동기로 클릭 이벤트를 적재 (추천 응답 지연에 영향을 주지 않도록 비차단 처리).
3. **프론트엔드 트래킹 연동 (`apps/frontend`)**
   - Top 3 카드 클릭, '가입하러 가기(`plan_url`)' 링크 클릭, '다른 요금제 더 보기(`/more`)' 클릭 시 피드백 API 호출 (`navigator.sendBeacon` 또는 `keepalive: true`).
4. **오프라인 배치 가중치 최적화 (Cron)**
   - 누적된 `(userPlan, userDemand, 추천 목록, 실제 클릭 planId)` 로그를 기반으로 `NDCG@3` 및 `Top-1 CTR`을 최대화하는 가중치 벡터 `(w_price, w_data, w_voice)`를 주기적으로 산출해 Redis에 배포.

---

## 2. 3단계: A/B 테스트 및 세그먼트별 동적 최적화 (Contextual Bandit)

### 목표
전역 단일 가중치를 넘어, 사용자 세그먼트별로 가장 전환율이 높은 가중치 조합을 실시간 실험·학습합니다.

### 구현 계획
1. **`X-Session-ID` 기반 A/B 실험 분배**
   - 익명 세션 ID 해시 기반으로 대조군(기본 가중치)과 실험군(보정/밴딧 가중치)을 일관되게 분배하고, 피드백 로그에 `experimentGroup`을 기록.
2. **세그먼트별 가중치 스토어 (Redis)**
   - 사용자 세그먼트(예: `저가·저데이터`, `고가·무제한`, `통화 중심`)별 가중치 후보(Arm)와 성공률 통계를 Redis에 캐싱해 Track 1 런타임 `< 5ms` 응답 속도를 유지.
3. **Contextual Bandit 업데이트 루프**
   - 가입 링크 클릭을 보상(Reward = 1)으로 집계해 Thompson Sampling 또는 UCB1 알고리즘으로 세그먼트별 최적 가중치 선택 확률을 지속 갱신.
