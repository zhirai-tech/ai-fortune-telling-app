import { describe, expect, it } from 'vitest';
import { createIChingService } from '../../apps/api/src/iching-service.js';
import { createDecisionService } from '../../modules/decision/service.js';
import type { ChatClient } from '../../modules/iching/agent/types.js';

const iching = createIChingService();

const comparePayload = {
  summary: '一个包含未核验数字的摘要。',
  options: [
    {
      label: '接受现在这份工作',
      summary: '模型声称这个机会的成功率是 70%。',
      gains: ['可能稳定'],
      costs: ['可能失去选择'],
      risks: ['成功率 70% 没有依据'],
      fit: '需要确认',
      reversibility: '中等',
      unknowns: ['真实情况'],
    },
    {
      label: '继续等新机会',
      summary: '继续等待。',
      gains: ['保留选择'],
      costs: ['时间成本'],
      risks: ['机会消失'],
      fit: '需要确认',
      reversibility: '较易',
      unknowns: ['新机会'],
    },
  ],
  keyUnknowns: [{ text: '真实机会', kind: 'user_fact' }],
  recommendation: '先确认新机会，不要相信没有出处的 70%。',
  actions: [{ title: '确认信息', detail: '问清楚岗位和时间', verify: '是否有书面信息' }],
  reviewQuestions: ['你最在意什么？'],
};

function service(client: ChatClient | null = null, model: string | null = null) {
  return createDecisionService({
    engine: iching.engine,
    knowledge: iching.knowledge,
    client,
    model,
  });
}

describe('decision fact boundary', () => {
  it('does not promote model numbers to verified facts', async () => {
    const client: ChatClient = {
      async chat() {
        return { content: JSON.stringify(comparePayload), model: 'fake-7b', elapsedMs: 1 };
      },
    };
    const result = await service(client, 'fake-7b').analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      method: 'compare',
      skipClarification: true,
    });
    expect(result.meta.source).toBe('ai');
    expect(result.analysis?.basis.verified).toEqual([]);
    expect(result.analysis?.basis.unverifiedClaims.join('\n')).toContain('70');
    expect(result.meta.notes.join('\n')).toContain('未经核验');
  });

  it('keeps user statements separate from inferred background', async () => {
    const result = await service().analyze({
      problem: '我要不要换工作？',
      skipClarification: true,
    });
    const basis = result.analysis?.basis;
    expect(basis?.userProvided.join('\n')).toContain('我要不要换工作');
    expect(basis?.verified).toEqual([]);
    expect(basis?.inferences.join('\n')).not.toContain('收入');
    expect(basis?.unknowns.length).toBeGreaterThan(0);
  });

  it('marks formal I Ching citations as verified sources', async () => {
    const result = await service().analyze({
      problem: '我想起一卦看看现在的工作状态。',
      method: 'iching',
      skipClarification: true,
    });
    expect(result.iching?.citations.length).toBeGreaterThan(0);
    expect(result.analysis?.basis.verified.length).toBeGreaterThan(0);
    expect(result.analysis?.basis.verified[0]).toContain('：');
  });
});
