import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const MOCK_INPUT_ID = 'e2e-input-123';

const mockRecommendationsResponse = {
  input_id: MOCK_INPUT_ID,
  recommended_at: '2026-12-21T01:00:00.000Z',
  recommended_plans: [
    {
      rank: 1,
      plan_id: 'plan-1',
      carrier_name: 'KT M모바일',
      base_network: 'KT',
      plan_name: '모두다 맘껏 100GB+',
      plan_url: 'https://example.com/plan-1',
      price: 33900,
      data_allowance: 100,
      data_speed_limit: 5,
      expected_savings: 55100,
    },
    {
      rank: 2,
      plan_id: 'plan-2',
      carrier_name: 'SK 7모바일',
      base_network: 'SKT',
      plan_name: 'LTE 유심 71GB+',
      plan_url: 'https://example.com/plan-2',
      price: 35000,
      data_allowance: 71,
      data_speed_limit: 3,
      expected_savings: 54000,
    },
    {
      rank: 3,
      plan_id: 'plan-3',
      carrier_name: 'U+ 유모바일',
      base_network: 'LGU+',
      plan_name: '데이터 무제한 15GB+',
      plan_url: 'https://example.com/plan-3',
      price: 29900,
      data_allowance: 15,
      data_speed_limit: 3,
      expected_savings: 59100,
    },
  ],
};

test.describe('진단 입력 및 AI 요금제 추천 핵심 플로우', () => {
  test('진단 입력 후 Top 3 결과 렌더링 및 비동기 AI 사유 로딩을 확인한다', async ({ page }) => {
    await page.route('**/api/v1/recommendations', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            id: MOCK_INPUT_ID,
            sessionId: 'e2e-session-123',
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.route(new RegExp(`/api/v1/recommendations/${MOCK_INPUT_ID}`), async (route) => {
      const url = route.request().url();
      if (url.includes('/summary')) {
        // 비동기 AI 사유 로딩 인디케이터를 확인할 수 있도록 지연 응답
        await new Promise((resolve) => setTimeout(resolve, 400));
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ai_summary_comment: '현재 요금제 대비 월 55,100원 절감 가능한 KT M모바일 요금제를 1순위로 추천합니다.',
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockRecommendationsResponse),
      });
    });

    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: '통신 3사 요금 내지 마세요, 알뜰폰으로 반값 할인받기' })
    ).toBeVisible();

    await page.getByRole('button', { name: /AI 추천 요금제 확인하기/ }).click();

    await expect(page).toHaveURL(new RegExp(`input_id=${MOCK_INPUT_ID}`));

    // Top 3 결과 카드 렌더링 확인
    await expect(page.getByRole('heading', { name: 'AI 추천 요금제' })).toBeVisible();
    await expect(page.getByText('👑 1위 강력추천')).toBeVisible();
    await expect(page.getByText('🥈 2위')).toBeVisible();
    await expect(page.getByText('🥉 3위')).toBeVisible();
    await expect(page.getByText('모두다 맘껏 100GB+')).toBeVisible();
    await expect(page.getByText('LTE 유심 71GB+')).toBeVisible();
    await expect(page.getByText('데이터 무제한 15GB+')).toBeVisible();

    // 비동기 AI 사유 로딩 중 -> 완료 전환 확인
    await expect(page.getByText('AI가 요금제를 분석 중입니다...')).toBeVisible();
    await expect(
      page.getByText('현재 요금제 대비 월 55,100원 절감 가능한 KT M모바일 요금제를 1순위로 추천합니다.')
    ).toBeVisible();
  });

  test('진단 생성 API 실패 시 폼 에러 메시지가 노출되고 재시도할 수 있다', async ({ page }) => {
    await page.route('**/api/v1/recommendations', async (route) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: '서버 일시적 오류가 발생했습니다.' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/');

    const submitButton = page.getByRole('button', { name: /AI 추천 요금제 확인하기/ });
    await submitButton.click();

    await expect(page.getByText('서버 일시적 오류가 발생했습니다.')).toBeVisible();
    await expect(submitButton).toBeEnabled();
  });

  test('추천 결과 API 실패 및 AI 요약 지연/실패 시 폴백 UI가 깨지지 않고 노출된다', async ({ page }) => {
    // Case 1: 추천 결과 조회 실패 시 폴백 UI 확인
    await page.route(/\/api\/v1\/recommendations\/failed-input/, async (route) => {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: '추천 결과를 불러올 수 없습니다.' }),
      });
    });

    await page.goto('/?input_id=failed-input');

    await expect(page.getByText('추천 결과를 불러올 수 없습니다.')).toBeVisible();
    await expect(page.getByRole('link', { name: '홈으로 돌아가 다시 시도하기' })).toBeVisible();

    // Case 2: 추천 결과는 성공했으나 AI 요약 API가 실패한 경우에도 Top 3 카드는 유지되고 폴백 문구가 노출됨
    await page.route(new RegExp(`/api/v1/recommendations/${MOCK_INPUT_ID}`), async (route) => {
      const url = route.request().url();
      if (url.includes('/summary')) {
        await route.fulfill({
          status: 504,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Gateway Timeout' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockRecommendationsResponse),
      });
    });

    await page.goto(`/?input_id=${MOCK_INPUT_ID}`);

    await expect(page.getByText('모두다 맘껏 100GB+')).toBeVisible();
    await expect(page.getByText('AI 요약을 불러오는 데 실패했습니다.')).toBeVisible();
  });

  test('결과 페이지 접근성 자동 검사(axe-core)를 통과한다', async ({ page }) => {
    await page.route(new RegExp(`/api/v1/recommendations/${MOCK_INPUT_ID}`), async (route) => {
      const url = route.request().url();
      if (url.includes('/summary')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ai_summary_comment: '현재 요금제 대비 월 55,100원 절감 가능한 KT M모바일 요금제를 1순위로 추천합니다.',
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockRecommendationsResponse),
      });
    });

    await page.goto(`/?input_id=${MOCK_INPUT_ID}`);
    await expect(page.getByRole('heading', { name: 'AI 추천 요금제' })).toBeVisible();
    await expect(page.getByText('모두다 맘껏 100GB+')).toBeVisible();

    const accessibilityScanResults = await new AxeBuilder({ page }).analyze();

    if (accessibilityScanResults.violations.length > 0) {
      console.log(
        'Axe violations:',
        JSON.stringify(
          accessibilityScanResults.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            description: v.description,
            nodes: v.nodes.map((n) => ({ target: n.target, failureSummary: n.failureSummary })),
          })),
          null,
          2
        )
      );
    }

    expect(accessibilityScanResults.violations).toEqual([]);
  });

  test('주요 결과 카드 레이아웃 시각 회귀 체크를 통과한다', async ({ page }) => {
    test.skip(process.platform !== 'linux', '시각 회귀 스냅샷은 Linux(Docker/CI) 환경에서만 검증합니다.');

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.route(new RegExp(`/api/v1/recommendations/${MOCK_INPUT_ID}`), async (route) => {
      const url = route.request().url();
      if (url.includes('/summary')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ai_summary_comment: '현재 요금제 대비 월 55,100원 절감 가능한 KT M모바일 요금제를 1순위로 추천합니다.',
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockRecommendationsResponse),
      });
    });

    await page.goto(`/?input_id=${MOCK_INPUT_ID}`);
    await expect(page.getByRole('heading', { name: 'AI 추천 요금제' })).toBeVisible();
    await expect(
      page.getByText('현재 요금제 대비 월 55,100원 절감 가능한 KT M모바일 요금제를 1순위로 추천합니다.')
    ).toBeVisible();

    // CountUp / Chart.js 애니메이션이 끝난 안정 상태에서 스크린샷 비교
    await page.waitForTimeout(1200);

    const recommendationSection = page.locator('#step-recommendation');
    await expect(recommendationSection).toHaveScreenshot('recommendation-top3.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });
});
