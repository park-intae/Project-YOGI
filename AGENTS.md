# Project YOGI — AI 에이전트 작업 규칙 (Harness)

이 문서는 AI 에이전트가 본 저장소에서 코드를 수정하고 검증할 때 반드시 따라야 하는 규칙을 정의합니다.

## 기본 검증 명령어

- 전체 린트: `npm run lint`
- 전체 단위/통합 테스트: `npm run test`
- 전체 빌드: `npm run build`
- 프론트엔드 E2E 테스트: `npm run test:e2e -w frontend`

## UI 및 프론트엔드 완료 조건 (강제 규칙)

`apps/frontend` 내 UI 컴포넌트, 페이지, 스타일, 상태 관리 또는 API 연동 코드를 수정한 경우, **아래 조건을 모두 통과해야 작업을 완료할 수 있습니다.**

1. **Playwright E2E 테스트 통과**
   - `npm run test:e2e -w frontend` 실행 시 모든 핵심 플로우(진단 입력 → Top 3 결과 및 비동기 AI 사유 로딩, API 실패/지연 시 폴백 UI 노출, `@axe-core/playwright` 접근성 검사)가 통과해야 합니다.
   - 신규 UI 플로우나 예외 상태를 추가했다면 `apps/frontend/e2e/`에 해당 E2E 시나리오를 함께 추가하거나 갱신해야 합니다.
   - 결과 카드 등 의도적인 레이아웃 변경으로 CI 시각 회귀(`toHaveScreenshot`)가 달라진 경우, Linux Playwright 컨테이너로 `*-linux.png` 기준 스냅샷을 함께 갱신해야 합니다.
2. **프론트엔드 단위 테스트 및 린트 통과**
   - `npm run test -w frontend` 및 `npm run lint -w frontend`가 오류 없이 통과해야 합니다.
3. **CI 호환성 유지**
   - E2E 테스트는 백엔드/외부 AI API에 직접 의존하지 않도록 `page.route()` 기반 네트워크 모킹을 유지해 GitHub Actions CI 환경에서도 결정적으로(deterministically) 통과해야 합니다.
