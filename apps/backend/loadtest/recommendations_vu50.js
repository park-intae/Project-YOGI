import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3002';

const postSessionDuration = new Trend('post_session_duration', true);
const getRecDuration = new Trend('get_recommendations_duration', true);
const getMoreDuration = new Trend('get_more_duration', true);
const getSummaryDuration = new Trend('get_summary_duration', true);
const flowErrorRate = new Rate('flow_error_rate');

export const options = {
  stages: [
    { duration: '5s', target: 50 },
    { duration: '25s', target: 50 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const BASE_NETWORKS = ['SKT망', 'KT망', 'LGU+망'];

export default function () {
  const sessionId = uuidv4();
  const baseNetwork = BASE_NETWORKS[Math.floor(Math.random() * BASE_NETWORKS.length)];

  const headers = {
    'Content-Type': 'application/json',
    'X-Session-ID': sessionId,
  };

  // 1. POST /api/v1/recommendations (세션 생성)
  const payload = JSON.stringify({
    input_type: 'BOTH',
    current_plan: {
      actual_carrier: 'KT',
      actual_base_network: 'KT망',
      actual_plan_name: 'LTE 데이터ON',
      actual_monthly_fee: 69000,
      actual_data_usage: 15,
      actual_voice_usage: 300,
    },
    demand_condition: {
      preferred_base_network: baseNetwork,
      max_budget: 40000,
      min_data_gb: 10,
      min_voice_min: 100,
    },
  });

  const postRes = http.post(`${BASE_URL}/api/v1/recommendations`, payload, { headers });
  postSessionDuration.add(postRes.timings.duration);

  const postOk = check(postRes, {
    'POST session 201': (r) => r.status === 201,
    'POST session has id': (r) => {
      try {
        return Boolean(r.json('id'));
      } catch {
        return false;
      }
    },
  });

  if (!postOk) {
    flowErrorRate.add(1);
    sleep(0.5);
    return;
  }

  const inputId = postRes.json('id');

  // 2. GET /api/v1/recommendations/:input_id (Track 1 TOP 3 추천)
  const getRes = http.get(`${BASE_URL}/api/v1/recommendations/${inputId}`, { headers });
  getRecDuration.add(getRes.timings.duration);

  const getOk = check(getRes, {
    'GET recommendations 200': (r) => r.status === 200,
    'GET recommendations has plans': (r) => {
      try {
        const plans = r.json('recommended_plans');
        return Array.isArray(plans) && plans.length > 0;
      } catch {
        return false;
      }
    },
  });

  // 3. GET /api/v1/recommendations/:input_id/more (차순위 추가 추천)
  let excludedParam = '';
  try {
    const plans = getRes.json('recommended_plans');
    if (Array.isArray(plans)) {
      excludedParam = `?excluded_ids=${plans.map((p) => p.plan_id).join(',')}`;
    }
  } catch {
    // ignore
  }

  const moreRes = http.get(
    `${BASE_URL}/api/v1/recommendations/${inputId}/more${excludedParam}`,
    { headers },
  );
  getMoreDuration.add(moreRes.timings.duration);

  const moreOk = check(moreRes, {
    'GET more 200': (r) => r.status === 200,
  });

  // 4. GET /api/v1/recommendations/:input_id/summary?dev_mode=true (Track 2 요약 Mock)
  const summaryRes = http.get(
    `${BASE_URL}/api/v1/recommendations/${inputId}/summary?dev_mode=true`,
    { headers },
  );
  getSummaryDuration.add(summaryRes.timings.duration);

  const summaryOk = check(summaryRes, {
    'GET summary 200': (r) => r.status === 200,
  });

  flowErrorRate.add(postOk && getOk && moreOk && summaryOk ? 0 : 1);
  sleep(0.5);
}
