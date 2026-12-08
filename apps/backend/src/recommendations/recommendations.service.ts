import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Logger,
  ServiceUnavailableException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../common/cache/cache.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI, Schema, SchemaType } from '@google/generative-ai';
import * as fs from 'fs';
import * as path from 'path';
import { getCarrierFilter } from '../common/utils/carrier.util';

@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name);
  private genAI!: GoogleGenerativeAI;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Optional() private readonly cacheService?: CacheService,
  ) {
    const apiKey =
      this.configService.get<string>('GEMINI_API_KEY') ||
      process.env.GEMINI_API_KEY;
    if (apiKey) {
      this.genAI = new GoogleGenerativeAI(apiKey);
    } else {
      this.logger.warn(
        'GEMINI_API_KEY is missing! Initialized with mock mode.',
      );
    }
  }

  async createSession(sessionId: string, dto: CreateSessionDto) {
    if (dto.input_type === 'PLAN' || dto.input_type === 'BOTH') {
      if (!dto.current_plan)
        throw new BadRequestException(
          'current_plan is required for this input_type.',
        );
    }
    if (dto.input_type === 'DEMAND' || dto.input_type === 'BOTH') {
      if (!dto.demand_condition)
        throw new BadRequestException(
          'demand_condition is required for this input_type.',
        );
    }

    const created = await this.prisma.inputSession.create({
      data: {
        sessionId,
        ...(dto.current_plan
          ? {
              userPlan: {
                create: {
                  carrier: dto.current_plan.actual_carrier,
                  baseNetwork:
                    dto.current_plan.actual_base_network || 'UNKNOWN',
                  planName: dto.current_plan.actual_plan_name,
                  networkType: 'UNKNOWN', // Legacy field fallback
                  baseFee: dto.current_plan.actual_monthly_fee,
                  dataAllowanceGb: dto.current_plan.actual_data_usage,
                  voiceAllowanceMin: dto.current_plan.actual_voice_usage,
                },
              },
            }
          : {}),
        ...(dto.demand_condition
          ? {
              userDemand: {
                create: {
                  preferredCarrier: dto.demand_condition.preferred_carrier_type,
                  preferredBaseNetwork:
                    dto.demand_condition.preferred_base_network,
                  preferredNetworkType:
                    dto.demand_condition.preferred_network_type,
                  maxFee: dto.demand_condition.max_budget,
                  minDataGb: dto.demand_condition.min_data_gb,
                  minVoiceMin: dto.demand_condition.min_voice_min,
                },
              },
            }
          : {}),
      },
      include: {
        userPlan: true,
        userDemand: true,
      },
    });

    await this.cacheService?.set(`session:${created.id}`, created, 300);
    return created;
  }

  /**
   * 데이터 제공량(GB)을 스코어링 연산용 수치로 정규화합니다.
   * 무제한(-1 또는 999 이상)은 150GB 상한선으로 정규화하며, 결측치/음수는 0으로 방어합니다.
   */
  private normalizeDataGb(val: any): number {
    if (val === undefined || val === null) return 0;
    const num = Number(val);
    if (isNaN(num)) return 0;
    if (num === -1 || num >= 999) return 150;
    return Math.max(0, num);
  }

  /**
   * 음성 통화 제공량(분)을 스코어링 연산용 수치로 정규화합니다.
   * 무제한(-1 또는 999 이상)은 1000분 상한선으로 정규화하며, 결측치/음수는 0으로 방어합니다.
   */
  private normalizeVoiceMin(val: any): number {
    if (val === undefined || val === null) return 0;
    const num = Number(val);
    if (isNaN(num)) return 0;
    if (num === -1 || num >= 999) return 1000;
    return Math.max(0, num);
  }

  /**
   * 사용자 요금제(userPlan)와 요구 조건(demand) 컨텍스트를 해석해
   * 상황별 동적 가중치(합계 100)를 산출합니다.
   */
  public resolveWeights(
    userPlan?: any,
    demand?: any,
  ): {
    priceWeight: number;
    dataWeight: number;
    voiceWeight: number;
    profile: 'COST_SAVING' | 'DATA_HEAVY' | 'VOICE_HEAVY' | 'BALANCED';
  } {
    const userFee = Math.max(0, Number(userPlan?.baseFee) || 0);
    const maxBudget = Math.max(0, Number(demand?.maxFee) || 0);
    const targetDataGb = Math.max(
      this.normalizeDataGb(userPlan?.dataAllowanceGb),
      this.normalizeDataGb(demand?.minDataGb),
    );
    const targetVoiceMin = Math.max(
      this.normalizeVoiceMin(userPlan?.voiceAllowanceMin),
      this.normalizeVoiceMin(demand?.minVoiceMin),
    );

    const isAggressiveSaving =
      (maxBudget > 0 && userFee > 0 && maxBudget <= userFee * 0.6) ||
      (maxBudget > 0 && maxBudget <= 15000);

    if (isAggressiveSaving && targetDataGb < 50) {
      return {
        priceWeight: 60,
        dataWeight: 25,
        voiceWeight: 15,
        profile: 'COST_SAVING',
      };
    }

    if (
      targetDataGb >= 50 ||
      (Number(demand?.minDataGb) > 0 && maxBudget === 0)
    ) {
      return {
        priceWeight: 25,
        dataWeight: 60,
        voiceWeight: 15,
        profile: 'DATA_HEAVY',
      };
    }

    if (targetVoiceMin >= 300 && targetDataGb <= 10) {
      return {
        priceWeight: 30,
        dataWeight: 25,
        voiceWeight: 45,
        profile: 'VOICE_HEAVY',
      };
    }

    return {
      priceWeight: 45,
      dataWeight: 40,
      voiceWeight: 15,
      profile: 'BALANCED',
    };
  }

  /**
   * 컨텍스트 기반 동적 가중치 다차원 정량 스코어링 엔진 (100점 만점)
   * - 기본(BALANCED): 요금 절감 45% + 데이터 충족 40% + 음성 통화 15%
   * - 입력 조건(절약/데이터/통화 우선)에 따라 가중치 자동 조정
   */
  public calculatePlanScore(plan: any, userPlan?: any, demand?: any): number {
    const weights = this.resolveWeights(userPlan, demand);

    // 1. 요금 절감 및 예산 효율 정규화 점수 (0.0 ~ 1.0)
    const planFee = Math.max(0, Number(plan?.baseFee) || 0);
    const userFee = Math.max(0, Number(userPlan?.baseFee) || 0);
    const maxBudget = Math.max(0, Number(demand?.maxFee) || 0);

    const referenceFee =
      userFee > 0 ? userFee : maxBudget > 0 ? maxBudget : 50000;

    let priceNorm = 0;
    if (planFee <= referenceFee) {
      const savingsRatio = (referenceFee - planFee) / referenceFee;
      priceNorm = (20 + Math.min(1, savingsRatio) * 25) / 45;
    } else {
      const overRatio = (planFee - referenceFee) / referenceFee;
      priceNorm = Math.max(0, 15 * (1 - overRatio)) / 45;
    }

    // 2. 데이터 제공량 충족도 정규화 점수 (0.0 ~ 1.0)
    const targetDataGb = Math.max(
      this.normalizeDataGb(userPlan?.dataAllowanceGb),
      this.normalizeDataGb(demand?.minDataGb),
    );
    const planDataGb = this.normalizeDataGb(plan?.dataAllowanceGb);

    let dataNorm = 0;
    if (targetDataGb > 0) {
      if (planDataGb >= targetDataGb) {
        const bonusRatio = Math.min(
          1,
          (planDataGb - targetDataGb) / Math.max(targetDataGb, 10),
        );
        dataNorm = (32 + bonusRatio * 8) / 40;
      } else {
        const fitRatio = planDataGb / targetDataGb;
        dataNorm = (Math.pow(fitRatio, 1.5) * 25) / 40;
      }
    } else {
      dataNorm = Math.min(1, planDataGb / 50);
    }

    // 3. 음성 통화량 충족도 정규화 점수 (0.0 ~ 1.0)
    const targetVoiceMin = Math.max(
      this.normalizeVoiceMin(userPlan?.voiceAllowanceMin),
      this.normalizeVoiceMin(demand?.minVoiceMin),
    );
    const planVoiceMin = this.normalizeVoiceMin(plan?.voiceAllowanceMin);

    let voiceNorm = 0;
    if (targetVoiceMin > 0) {
      if (planVoiceMin >= targetVoiceMin) {
        const bonusRatio = Math.min(
          1,
          (planVoiceMin - targetVoiceMin) / Math.max(targetVoiceMin, 100),
        );
        voiceNorm = (12 + bonusRatio * 3) / 15;
      } else {
        const fitRatio = planVoiceMin / targetVoiceMin;
        voiceNorm = (fitRatio * 10) / 15;
      }
    } else {
      voiceNorm = Math.min(1, planVoiceMin / 300);
    }

    const totalScore =
      priceNorm * weights.priceWeight +
      dataNorm * weights.dataWeight +
      voiceNorm * weights.voiceWeight;

    return Number(totalScore.toFixed(2));
  }

  private async getSessionWithDetails(inputId: string, sessionId: string) {
    const cacheKey = `session:${inputId}`;
    let session = await this.cacheService?.get<any>(cacheKey);

    if (!session) {
      session = await this.prisma.inputSession.findUnique({
        where: { id: inputId },
        include: {
          userPlan: true,
          userDemand: true,
        },
      });
      if (session) {
        await this.cacheService?.set(cacheKey, session, 300);
      }
    }

    if (!session) {
      throw new NotFoundException(
        'Session data not found for the given input_id',
      );
    }

    if (session.sessionId !== sessionId) {
      throw new ForbiddenException('Forbidden. Session ID mismatch.');
    }

    return session;
  }

  private async getCandidatePlans(demand: any, limit = 15, userPlan?: any) {
    const cacheKey = 'plans:active';
    let allActivePlans = await this.cacheService?.get<any[]>(cacheKey);

    if (!allActivePlans) {
      allActivePlans = await this.prisma.plan.findMany({
        where: { baseFee: { gt: 0 } },
        orderBy: { baseFee: 'asc' },
        select: {
          id: true,
          carrier: true,
          baseNetwork: true,
          networkType: true,
          planName: true,
          baseFee: true,
          dataAllowanceGb: true,
          voiceAllowanceMin: true,
          planUrl: true,
        },
      });

      if (allActivePlans && allActivePlans.length > 0) {
        await this.cacheService?.set(cacheKey, allActivePlans, 3600);
      }
    }

    if (!allActivePlans || allActivePlans.length === 0) {
      return [];
    }

    const candidates = allActivePlans.filter((plan) => {
      if (demand?.maxFee && plan.baseFee > demand.maxFee) return false;
      if (demand?.preferredCarrier && plan.carrier !== demand.preferredCarrier)
        return false;
      if (
        demand?.preferredBaseNetwork &&
        plan.baseNetwork !== demand.preferredBaseNetwork
      )
        return false;
      if (
        demand?.preferredNetworkType &&
        plan.networkType !== demand.preferredNetworkType
      )
        return false;
      return true;
    });

    if (candidates.length === 0) {
      return [];
    }

    const scoredCandidates = candidates
      .map((plan) => ({
        plan,
        score: this.calculatePlanScore(plan, userPlan, demand),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }
        return (Number(a.plan?.baseFee) || 0) - (Number(b.plan?.baseFee) || 0);
      })
      .map((item) => item.plan);

    return scoredCandidates.slice(0, limit);
  }

  async getRecommendationsData(
    inputId: string,
    sessionId: string,
    isDevMode = false,
  ) {
    const session = await this.getSessionWithDetails(inputId, sessionId);

    const candidatePlans = await this.getCandidatePlans(
      session.userDemand,
      3,
      session.userPlan,
    );
    const userBaseFee = session.userPlan?.baseFee || 0;

    const recommendedPlans = candidatePlans.map((cp, idx) => {
      const expectedSavings = Math.max(0, userBaseFee - cp.baseFee);
      return {
        rank: idx + 1,
        plan_id: cp.id.toString(),
        plan_url: cp.planUrl || null,
        carrier_name: cp.carrier,
        base_network: cp.baseNetwork || '알 수 없음',
        plan_name: cp.planName,
        price: cp.baseFee,
        data_allowance: cp.dataAllowanceGb,
        data_speed_limit: 0,
        expected_savings: expectedSavings,
      };
    });

    return {
      input_id: inputId,
      recommended_at: new Date().toISOString(),
      recommended_plans: recommendedPlans,
    };
  }

  async getMoreRecommendationsData(
    inputId: string,
    sessionId: string,
    excludedIds: string[],
    isDevMode = false,
  ) {
    const session = await this.getSessionWithDetails(inputId, sessionId);

    let candidatePlans = await this.getCandidatePlans(
      session.userDemand,
      15,
      session.userPlan,
    );

    if (excludedIds && excludedIds.length > 0) {
      candidatePlans = candidatePlans.filter(
        (p) => !excludedIds.includes(p.id.toString()),
      );
    }

    const additionalCandidates = candidatePlans.slice(0, 5);

    if (additionalCandidates.length === 0) {
      return {
        input_id: inputId,
        recommended_at: new Date().toISOString(),
        recommended_plans: [],
      };
    }

    const userBaseFee = session.userPlan?.baseFee || 0;

    const recommendedPlans = additionalCandidates.map((cp, idx) => {
      const expectedSavings = Math.max(0, userBaseFee - cp.baseFee);
      return {
        rank: idx + 4, // Just a visual continuation, might not be accurate if excludedIds length differs, but let's keep it simple
        plan_id: cp.id.toString(),
        plan_url: cp.planUrl || null,
        carrier_name: cp.carrier,
        base_network: cp.baseNetwork || '알 수 없음',
        plan_name: cp.planName,
        price: cp.baseFee,
        data_allowance: cp.dataAllowanceGb,
        data_speed_limit: 0,
        expected_savings: expectedSavings,
      };
    });

    return {
      input_id: inputId,
      recommended_at: new Date().toISOString(),
      recommended_plans: recommendedPlans,
    };
  }

  async getRecommendationSummary(
    inputId: string,
    sessionId: string,
    isDevMode = false,
  ) {
    const session = await this.getSessionWithDetails(inputId, sessionId);

    const candidatePlans = await this.getCandidatePlans(
      session.userDemand,
      3,
      session.userPlan,
    );

    if (isDevMode || !this.genAI || process.env.NODE_ENV === 'test') {
      this.logger.warn(
        'Running in Dev/Mock mode or Gemini API key not found. Returning mock summary.',
      );
      return {
        ai_summary_comment:
          'API 키가 없거나 개발(Mock) 모드이므로 임시 요약 멘트를 반환합니다.',
      };
    }

    const summaryCacheKey = `summary:${inputId}`;
    const cachedSummary = await this.cacheService?.get<{
      ai_summary_comment: string;
    }>(summaryCacheKey);
    if (cachedSummary) {
      return cachedSummary;
    }

    try {
      const promptPath = path.join(
        process.cwd(),
        '../../antigravity/prompts/recommendation_summary_v1.md',
      );
      let promptTemplate = fs.readFileSync(promptPath, 'utf-8');

      const formatAllowance = (
        val: unknown,
        unit: 'GB' | '분',
      ): string => {
        if (val === undefined || val === null) return '없음';
        const num = Number(val);
        if (isNaN(num)) return '없음';
        if (num === -1 || num >= 999) return '무제한';
        return `${num}${unit}`;
      };

      const up = session.userPlan || ({} as any);

      const compactCandidates = candidatePlans.map((cp) => ({
        planName: cp.planName,
        price: cp.baseFee,
        carrier: cp.carrier,
        dataAllowance: formatAllowance(cp.dataAllowanceGb, 'GB'),
        voiceAllowance: formatAllowance(cp.voiceAllowanceMin, '분'),
      }));

      promptTemplate = promptTemplate
        .replace('{{user_carrier}}', up.carrier || '없음')
        .replace('{{user_plan_name}}', up.planName || '없음')
        .replace('{{user_base_fee}}', up.baseFee?.toString() || '0')
        .replace(
          '{{user_data_allowance}}',
          session.userPlan
            ? formatAllowance(up.dataAllowanceGb, 'GB')
            : '없음',
        )
        .replace(
          '{{user_voice_allowance}}',
          session.userPlan
            ? formatAllowance(up.voiceAllowanceMin, '분')
            : '없음',
        )
        .replace(
          '{{candidate_plans_json}}',
          JSON.stringify(compactCandidates, null, 2),
        );

      const primaryModelName =
        this.configService.get<string>('GEMINI_MODEL') ||
        process.env.GEMINI_MODEL ||
        'gemini-flash-lite-latest';
      const fallbackModelName =
        this.configService.get<string>('GEMINI_FALLBACK_MODEL') ||
        process.env.GEMINI_FALLBACK_MODEL ||
        'gemini-flash-latest';

      const createSummaryModel = (modelName: string) =>
        this.genAI.getGenerativeModel({
          model: modelName,
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
            responseSchema: {
              type: SchemaType.OBJECT,
              properties: {
                ai_summary_comment: { type: SchemaType.STRING },
              },
              required: ['ai_summary_comment'],
            },
          },
        });

      const maxAttempts = 2;
      let result: any;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const targetModelName =
          attempt === 1 ? primaryModelName : fallbackModelName;
        this.logger.log(
          `Calling Gemini API (${targetModelName}, attempt ${attempt}/${maxAttempts}) for inputId: ${inputId}`,
        );
        try {
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Gemini API timeout')), 10000),
          );
          result = await Promise.race([
            createSummaryModel(targetModelName).generateContent(promptTemplate),
            timeoutPromise,
          ]);
          break;
        } catch (err) {
          if (attempt === maxAttempts) throw err;
          this.logger.warn(
            `Gemini API attempt ${attempt} (${targetModelName}) failed (${(err as Error).message}), retrying with ${fallbackModelName}...`,
          );
          await new Promise((r) => setTimeout(r, 500));
        }
      }

      const responseText = result.response.text();
      const parsed = JSON.parse(responseText);
      const summaryResult = {
        ai_summary_comment: parsed.ai_summary_comment,
      };

      await this.cacheService?.set(summaryCacheKey, summaryResult, 3600);
      return summaryResult;
    } catch (error) {
      this.logger.error(`AI Summary failed: ${(error as Error).message}`);
      throw new ServiceUnavailableException('AI 요약 생성 실패');
    }
  }
}
