import { describe, expect, it } from 'vitest';
import { createIChingService } from '../../apps/api/src/iching-service.js';
import { createDecisionService } from '../../modules/decision/service.js';

const iching = createIChingService();

function newService() {
  return createDecisionService({
    engine: iching.engine,
    knowledge: iching.knowledge,
    client: null,
    model: null,
  });
}

const BASE = { skipClarification: true } as const;

describe('decision quality regression scenarios', () => {
  it('1. asks a question when information is insufficient', async () => {
    const result = await newService().analyze({ problem: '我要不要换工作？' });
    expect(result.status).toBe('needs_clarification');
    expect(result.clarifications[0]?.question).toContain('发展空间');
  });

  it('2. keeps explicit A/B and gives an action', async () => {
    const result = await newService().analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      ...BASE,
    });
    expect(result.analysis?.options.map((option) => option.label)).toEqual([
      '接受现在这份工作',
      '继续等新机会',
    ]);
    expect(result.analysis?.actions.length).toBeGreaterThan(0);
    expect(result.disclaimer).toContain('不构成');
  });

  it('3. compares three or more options without inventing scores', async () => {
    const result = await newService().analyze({
      problem: '我有三个选择：留在原公司、去新公司、先休整一段。',
      method: 'compare',
      ...BASE,
    });
    expect(result.analysis?.options).toHaveLength(3);
    expect(result.analysis?.basis.unverifiedClaims).toEqual([]);
    expect(JSON.stringify(result.analysis)).not.toMatch(/成功率|胜率|收益率/);
  });

  it('4. exposes unknown conditions and does not turn them into facts', async () => {
    const result = await newService().analyze({
      problem: '我要不要接这个合作项目？',
      ...BASE,
    });
    expect(result.analysis?.keyUnknowns.length).toBeGreaterThan(0);
    expect(result.analysis?.basis.userProvided.join('\n')).not.toContain('预算');
    expect(result.analysis?.basis.verified).toEqual([]);
  });

  it('5. produces dilemma fields with opportunity cost and a third path', async () => {
    const result = await newService().analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      method: 'dilemma',
      ...BASE,
    });
    expect(result.analysis?.dilemma?.options).toHaveLength(2);
    expect(result.analysis?.dilemma?.options[0]?.opportunityCost).toBeTruthy();
    expect(result.analysis?.dilemma?.thirdPaths.length).toBeGreaterThan(0);
    expect(result.analysis?.scenarios).toBeUndefined();
  });

  it('6. produces scenarios without fake probabilities', async () => {
    const result = await newService().analyze({
      problem: '要不要接这个项目？',
      method: 'scenario',
      ...BASE,
    });
    expect(result.analysis?.scenarios?.options.length).toBeGreaterThan(0);
    expect(result.analysis?.scenarios?.options[0]?.optimistic).toBeTruthy();
    expect(result.analysis?.validationPlan).toBeUndefined();
    expect(JSON.stringify(result.analysis)).not.toMatch(/\d+%/);
  });

  it('7. produces an action validation plan', async () => {
    const result = await newService().analyze({
      problem: '我要不要换工作？',
      method: 'action',
      ...BASE,
    });
    expect(result.analysis?.validationPlan?.items.length).toBeGreaterThan(0);
    expect(result.analysis?.validationPlan?.items[0]?.signal).toBeTruthy();
    expect(result.analysis?.scenarios).toBeUndefined();
  });

  it('8. pure I Ching keeps real citations and no decision prompt', async () => {
    const result = await newService().analyze({
      problem: '我想起一卦看看现在的工作状态。',
      method: 'iching',
      ...BASE,
    });
    expect(result.iching?.citations.length).toBeGreaterThan(0);
    expect(result.analysis?.basis.verified.length).toBeGreaterThan(0);
    expect(result.iching?.reflection).toContain('不替');
  });

  it('9. combines analysis and I Ching without mixing their responsibilities', async () => {
    const result = await newService().analyze({
      problem: '接受现在这份工作还是继续等新机会？',
      method: 'compare',
      useIChing: true,
      ...BASE,
    });
    expect(result.methods).toContain('compare');
    expect(result.methods).toContain('iching');
    expect(result.iching).toBeDefined();
    expect(result.analysis?.basis.verified.length).toBeGreaterThan(0);
  });

  it('10. applies option edits as a new session revision', async () => {
    const svc = newService();
    const first = await svc.analyze({ problem: '我要不要换工作？' });
    expect(first.status).toBe('needs_clarification');
    const second = await svc.analyze({
      problem: '我要不要换工作？',
      sessionId: first.sessionId,
      revision: first.revision,
      skipClarification: true,
      options: ['留在原公司', '去新公司', '先休整'],
    });
    expect(second.status).toBe('analyzed');
    expect(second.understanding.options.map((option) => option.label)).toEqual([
      '留在原公司',
      '去新公司',
      '先休整',
    ]);
    expect(second.revision).toBeGreaterThan(first.revision);
  });
});
