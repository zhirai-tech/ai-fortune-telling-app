import { describe, expect, it } from 'vitest';
import { createIChingService } from '../../apps/api/src/iching-service.js';
import { createDecisionService } from '../../modules/decision/service.js';
import type { ChatClient } from '../../modules/iching/agent/types.js';

const iching = createIChingService();

function service(client: ChatClient | null = null, model: string | null = null) {
  return createDecisionService({
    engine: iching.engine,
    knowledge: iching.knowledge,
    client,
    model,
  });
}

const validAiPayload = {
  summary: '这是一个工作选择问题，需要先补齐关键信息，再比较两个方向。',
  options: [
    {
      label: '接受现在这份工作',
      summary: '接受意味着先获得稳定收入，但需要承担新环境的适配成本。',
      gains: ['稳定收入'],
      costs: ['适应成本'],
      risks: ['信息不足'],
      fit: '更看重稳定时更匹配',
      reversibility: '中等，试用期内可调整',
      unknowns: ['团队真实情况'],
    },
    {
      label: '继续等新机会',
      summary: '等待意味着保留选择权，但需要承担时间和机会成本。',
      gains: ['保留选择权'],
      costs: ['时间成本'],
      risks: ['机会窗口消失'],
      fit: '有明确备选时更匹配',
      reversibility: '较易，但可能错过当前机会',
      unknowns: ['新机会是否真实'],
    },
  ],
  keyUnknowns: [{ text: '新机会是否真实存在', kind: 'user_fact' }],
  recommendation: '先确认新机会的真实性，再决定是否放弃当前选择。',
  actions: [{ title: '确认新机会', detail: '约一次具体沟通', verify: '是否有明确的岗位和时间' }],
  reviewQuestions: ['你更在意稳定还是成长？'],
  dilemma: {
    options: [
      {
        label: '接受现在这份工作',
        bestCase: '快速稳定',
        worstCase: '错过更好的机会',
        opportunityCost: '放弃等待新机会',
        givingUp: '一部分选择权',
        acceptableIf: '新机会不明确时',
      },
      {
        label: '继续等新机会',
        bestCase: '找到更匹配的工作',
        worstCase: '等待过久',
        opportunityCost: '放弃当前稳定收入',
        givingUp: '当前工作的确定性',
        acceptableIf: '有明确时间上限时',
      },
    ],
    thirdPaths: ['先接受并继续观察'],
    nonNegotiables: ['不能长期没有收入'],
  },
  validationPlan: {
    items: [
      {
        assumption: '新机会真实存在',
        action: '约一次具体沟通',
        signal: '对方给出明确岗位和时间',
        decisionRule: '如果对方无法给出明确信息，先接受当前工作',
        cost: '一次沟通时间',
      },
    ],
  },
};

describe('decision engine', () => {
  it('asks one key clarification for a short career question', async () => {
    const result = await service().analyze({ problem: '我要不要换工作？' });
    expect(result.status).toBe('needs_clarification');
    expect(result.clarifications).toHaveLength(1);
    expect(result.clarifications[0]?.question).toContain('发展空间');
    expect(result.analysis).toBeUndefined();
  });

  it('keeps explicit A/B options and produces a local fallback analysis', async () => {
    const result = await service().analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      skipClarification: true,
    });
    expect(result.status).toBe('analyzed');
    expect(result.understanding.options.map((option) => option.label)).toEqual([
      '接受现在这份工作',
      '继续等新机会',
    ]);
    expect(result.analysis?.options).toHaveLength(2);
    expect(result.meta.source).toBe('local');
  });

  it('keeps three explicitly listed options', async () => {
    const result = await service().analyze({
      problem: '我有三个选择：留在原公司、去新公司、先休整一段。',
      skipClarification: true,
    });
    expect(result.status).toBe('analyzed');
    expect(result.understanding.options.map((option) => option.label)).toEqual([
      '留在原公司',
      '去新公司',
      '先休整一段',
    ]);
    expect(result.analysis?.options).toHaveLength(3);
  });

  it('supports multiple rounds without repeating questions', async () => {
    const store = service();
    const first = await store.analyze({ problem: '我要不要换工作？' });
    expect(first.status).toBe('needs_clarification');
    expect(first.sessionId).toBeTruthy();

    const firstQuestion = first.clarifications[0]?.question || '';
    const second = await store.analyze({
      problem: '我要不要换工作？',
      sessionId: first.sessionId,
      revision: first.revision,
      clarifications: [{ question: firstQuestion, answer: '主要是发展空间，也有一家公司在接触。' }],
    });
    expect(second.status).toBe('needs_clarification');
    expect(second.sessionId).toBe(first.sessionId);
    expect(second.clarifications[0]?.question).not.toBe(firstQuestion);
    expect(second.askedQuestions).toContain(firstQuestion);

    const secondQuestion = second.clarifications[0]?.question || '';
    const third = await store.analyze({
      problem: '我要不要换工作？',
      sessionId: first.sessionId,
      revision: second.revision,
      clarifications: [{ question: secondQuestion, answer: '未来一年最想保住稳定，也想有成长。' }],
    });
    expect(third.status).toBe('needs_clarification');
    expect(third.askedQuestions).toContain(secondQuestion);
    expect(third.clarifications[0]?.question).not.toBe(secondQuestion);

    const thirdQuestion = third.clarifications[0]?.question || '';
    const final = await store.analyze({
      problem: '我要不要换工作？',
      sessionId: first.sessionId,
      revision: third.revision,
      clarifications: [{ question: thirdQuestion, answer: '希望三个月内决定。' }],
    });
    expect(final.status).toBe('analyzed');
    expect(final.understanding.context).toContain('发展空间');
    expect(final.analysis).toBeDefined();
    expect(final.askedQuestions).toHaveLength(3);
  });

  it('produces method-specific local sections', async () => {
    const scenario = await service().analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      method: 'scenario',
      skipClarification: true,
    });
    expect(scenario.analysis?.scenarios?.options).toHaveLength(2);
    expect(scenario.analysis?.dilemma).toBeUndefined();

    const dilemma = await service().analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      method: 'dilemma',
      skipClarification: true,
    });
    expect(dilemma.analysis?.dilemma?.thirdPaths.length).toBeGreaterThan(0);
    expect(dilemma.analysis?.scenarios).toBeUndefined();

    const action = await service().analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      method: 'action',
      skipClarification: true,
    });
    expect(action.analysis?.validationPlan?.items.length).toBeGreaterThan(0);
  });

  it('combines a real I Ching reading with a chosen method', async () => {
    const result = await service().analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      method: 'compare',
      useIChing: true,
      skipClarification: true,
    });
    expect(result.methods).toContain('compare');
    expect(result.methods).toContain('iching');
    expect(result.iching).toBeDefined();
  });

  it('supports a pure I Ching reading with real citations', async () => {
    const result = await service().analyze({
      problem: '我想起一卦看看现在的工作状态。',
      method: 'iching',
      skipClarification: true,
    });
    expect(result.status).toBe('analyzed');
    expect(result.iching).toBeDefined();
    expect(result.iching?.primary.name).toBeTruthy();
    expect(result.iching?.citations.length).toBeGreaterThan(0);
    expect(result.iching?.citations[0]?.text).toBeTruthy();
  });

  it('uses validated AI output when the client is available', async () => {
    const client: ChatClient = {
      async chat() {
        return {
          content: JSON.stringify(validAiPayload),
          model: 'fake-7b',
          elapsedMs: 3,
        };
      },
    };
    const result = await service(client, 'fake-7b').analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      skipClarification: true,
    });
    expect(result.status).toBe('analyzed');
    expect(result.meta.source).toBe('ai');
    expect(result.analysis?.options.map((option) => option.label)).toEqual([
      '接受现在这份工作',
      '继续等新机会',
    ]);
  });

  it('falls back when a required method section is missing', async () => {
    const client: ChatClient = {
      async chat() {
        return { content: JSON.stringify(validAiPayload), model: 'fake-7b', elapsedMs: 1 };
      },
    };
    const result = await service(client, 'fake-7b').analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      method: 'scenario',
      skipClarification: true,
    });
    expect(result.meta.source).toBe('local');
    expect(result.analysis?.scenarios?.options).toHaveLength(2);
  });

  it('falls back to local analysis when AI output is invalid', async () => {
    const client: ChatClient = {
      async chat() {
        return { content: 'not-json', model: 'fake-7b', elapsedMs: 1 };
      },
    };
    const result = await service(client, 'fake-7b').analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      skipClarification: true,
    });
    expect(result.meta.source).toBe('local');
    expect(result.meta.notes.some((note) => note.includes('失败'))).toBe(true);
  });
});
