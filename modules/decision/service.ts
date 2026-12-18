import type { IChingEngine } from '../iching/engine/types.js';
import type { IChingKnowledgeService } from '../iching/knowledge/query-types.js';
import type { ChatClient, ChatUsage } from '../iching/agent/types.js';
import { analyzeWithModel } from './ai.js';
import {
  buildUnderstanding,
  clarificationReasons,
  classifyDecision,
  extractOptions,
  MAX_CLARIFICATIONS,
  nextClarifyingQuestion,
  recommendMethods,
} from './classify.js';
import { buildIChingReading } from './iching.js';
import { auditUnverifiedClaims } from './claims.js';
import { buildLocalAnalysis } from './local-analysis.js';
import { DecisionSessionStore } from './session.js';
import { getAlgorithm } from '../algorithms/registry.js';
import type {
  DecisionAnalysis,
  DecisionIChing,
  DecisionMethod,
  DecisionRequest,
  DecisionResult,
  DecisionService,
} from './types.js';

export class DecisionInputError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode = 400,
  ) {
    super(message);
    this.name = 'DecisionInputError';
  }
}

export interface DecisionServiceConfig {
  readonly engine: IChingEngine;
  readonly knowledge: IChingKnowledgeService;
  readonly client: ChatClient | null;
  readonly model: string | null;
  readonly sessionStore?: DecisionSessionStore;
}

const DISCLAIMER =
  '本分析用于整理思路与自我反思，不构成医疗、法律、投资或人生决定的专业建议；易经内容仅供文化参考，不预测现实结果。';

function validateRequest(request: DecisionRequest): string {
  const problem = String(request.problem || '').trim();
  if (!problem) {
    throw new DecisionInputError('INVALID_PROBLEM', 'problem must not be empty');
  }
  if (problem.length > 2000) {
    throw new DecisionInputError('INVALID_PROBLEM', 'problem must be at most 2000 characters');
  }
  if (request.context && request.context.length > 4000) {
    throw new DecisionInputError('INVALID_CONTEXT', 'context is too long');
  }
  if (request.options && request.options.length > 6) {
    throw new DecisionInputError('INVALID_OPTIONS', 'at most 6 options are supported');
  }
  return problem;
}

function emptyAnalysisNote(source: 'ai' | 'local', methods: readonly DecisionMethod[]): string {
  return source === 'ai'
    ? `已使用本地模型按 ${methods.join(' + ')} 生成分析。`
    : `本地模型不可用，当前显示的是规则化降级分析（${methods.join(' + ') || '未指定方法'}）。`;
}

export function createDecisionService(config: DecisionServiceConfig): DecisionService {
  const available = Boolean(config.client && config.model);
  const sessions = config.sessionStore ?? new DecisionSessionStore();

  const analyze = async (request: DecisionRequest): Promise<DecisionResult> => {
    const problem = validateRequest(request);
    const session = sessions.resolve(request);
    const type = classifyDecision(problem);
    const options = extractOptions(problem, session.options.length ? session.options : undefined);
    const understanding = buildUnderstanding(
      {
        ...request,
        problem,
        context: sessions.contextFor(session),
        options: session.options,
      },
      problem,
      type,
      options,
      [],
    );
    const recommendedMethods = recommendMethods(type, understanding.options, {
      ...request,
      method: session.method,
      useIChing: session.useIChing,
    });
    const methods: DecisionMethod[] =
      session.method === 'iching'
        ? ['iching']
        : [...recommendedMethods, ...(session.useIChing ? (['iching'] as const) : [])];
    const uniqueMethods = [...new Set(methods)];

    const allowQuestions = session.method !== 'iching';
    const question = nextClarifyingQuestion(
      type,
      session.askedQuestions,
      session.skipped || Boolean(request.skipClarification),
      allowQuestions,
    );
    if (question) {
      sessions.markAsked(session, question);
      return {
        status: 'needs_clarification',
        understanding,
        recommendedMethods,
        methods: uniqueMethods,
        clarifications: [{ question, reason: clarificationReasons(type) }],
        sessionId: session.id,
        revision: session.revision,
        askedQuestions: [...session.askedQuestions],
        meta: {
          source: 'local',
          model: config.model,
          elapsedMs: 0,
          notes: [
            `第 ${session.askedQuestions.length} 个关键问题；回答后继续，不想补充可以跳过直接分析。`,
          ],
        },
        disclaimer: DISCLAIMER,
      };
    }

    const needsReading = uniqueMethods.includes('iching');
    if (needsReading && getAlgorithm('iching')?.available !== true) {
      throw new DecisionInputError(
        'ALGORITHM_UNAVAILABLE',
        'I Ching is not available in the current algorithm registry',
        409,
      );
    }
    let iching: DecisionIChing | undefined;
    if (needsReading) {
      iching = buildIChingReading(understanding, config.engine, config.knowledge);
    }

    let analysis: DecisionAnalysis | undefined;
    let source: 'ai' | 'local' = 'local';
    let elapsedMs = 0;
    let usage: ChatUsage | undefined;
    const notes: string[] = [];
    if (session.askedQuestions.length >= MAX_CLARIFICATIONS && !session.skipped) {
      notes.push('已达到追问上限，以下分析基于现有信息；未确认的部分仍按未知处理。');
    }

    if (config.client && config.model && uniqueMethods.some((method) => method !== 'iching')) {
      try {
        const ai = await analyzeWithModel(
          config.client,
          config.model,
          understanding,
          uniqueMethods,
          iching,
        );
        analysis = ai.analysis;
        source = 'ai';
        elapsedMs = ai.elapsedMs;
        usage = ai.usage;
        if (iching && ai.ichingReflection) {
          iching = { ...iching, reflection: ai.ichingReflection };
        }
      } catch (error) {
        notes.push(
          `本地模型分析失败，已保留规则化分析。原因：${error instanceof Error ? error.name : 'unknown'}`,
        );
      }
    }

    if (!analysis) {
      analysis = buildLocalAnalysis(understanding, uniqueMethods);
      notes.push(
        uniqueMethods.length === 1 && uniqueMethods[0] === 'iching'
          ? '易经模式：使用真实起卦与正式资料，解读只作文化反思。'
          : emptyAnalysisNote('local', uniqueMethods),
      );
    } else {
      notes.push(emptyAnalysisNote('ai', uniqueMethods));
    }

    const unverifiedClaims = auditUnverifiedClaims(analysis, understanding);
    if (unverifiedClaims.length > 0) {
      analysis = {
        ...analysis,
        basis: { ...analysis.basis, unverifiedClaims },
      };
      if (source === 'ai') {
        notes.push(
          '模型输出包含具体数字或外部信息，但没有用户提供或可核验依据，已标记为未经核验。',
        );
      }
    }
    if (iching && iching.citations.length > 0) {
      analysis = {
        ...analysis,
        basis: {
          ...analysis.basis,
          verified: iching.citations.map(
            (citation) =>
              `${citation.hexagramName} ${citation.contentType}${citation.position ? ` 第${citation.position}爻` : ''}：${citation.text}`,
          ),
        },
      };
    }

    if (understanding.decisionType === 'health') {
      notes.push('健康问题请优先咨询医生或专业人员，本分析不能替代诊断。');
    }
    if (understanding.decisionType === 'finance') {
      notes.push('涉及投资或大额资金时，请先确认最坏损失和流动性需求；本分析不构成投资建议。');
    }

    return {
      status: 'analyzed',
      understanding,
      recommendedMethods,
      methods: uniqueMethods,
      clarifications: [],
      sessionId: session.id,
      revision: session.revision,
      askedQuestions: [...session.askedQuestions],
      analysis,
      ...(iching ? { iching } : {}),
      meta: {
        source,
        model: config.model,
        elapsedMs,
        notes,
        ...(usage ? { usage } : {}),
      },
      disclaimer: DISCLAIMER,
    };
  };

  return { available, model: config.model, analyze };
}
