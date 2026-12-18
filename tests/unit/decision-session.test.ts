import { describe, expect, it } from 'vitest';
import { createIChingService } from '../../apps/api/src/iching-service.js';
import { createDecisionService } from '../../modules/decision/service.js';
import { DecisionSessionError, DecisionSessionStore } from '../../modules/decision/session.js';

const iching = createIChingService();

function setup() {
  let now = 1_000_000;
  const store = new DecisionSessionStore(1000, () => now);
  const service = createDecisionService({
    engine: iching.engine,
    knowledge: iching.knowledge,
    client: null,
    model: null,
    sessionStore: store,
  });
  return {
    service,
    advance(ms: number) {
      now += ms;
    },
  };
}

describe('decision session versioning', () => {
  it('rejects the second write from the same stale revision', async () => {
    const { service } = setup();
    const first = await service.analyze({ problem: '我要不要换工作？' });
    expect(first.status).toBe('needs_clarification');
    const question = first.clarifications[0]?.question || '';
    const revision = first.revision;
    const sessionId = first.sessionId;

    const applied = await service.analyze({
      problem: '我要不要换工作？',
      sessionId,
      revision,
      clarifications: [{ question, answer: '主要是发展空间。' }],
    });
    expect(applied.status).toBe('needs_clarification');

    await expect(
      service.analyze({
        problem: '我要不要换工作？',
        sessionId,
        revision,
        clarifications: [{ question, answer: '重复提交。' }],
      }),
    ).rejects.toMatchObject({ code: 'SESSION_REVISION_CONFLICT', statusCode: 409 });
  });

  it('rejects an old request after a newer request arrives', async () => {
    const { service } = setup();
    const first = await service.analyze({ problem: '我要不要换工作？' });
    const question = first.clarifications[0]?.question || '';
    const base = {
      problem: '我要不要换工作？',
      sessionId: first.sessionId,
      revision: first.revision,
    };
    await service.analyze({
      ...base,
      clarifications: [{ question, answer: '主要是发展空间。' }],
    });
    await expect(
      service.analyze({
        ...base,
        clarifications: [{ question, answer: '迟到的回答。' }],
      }),
    ).rejects.toMatchObject({ code: 'SESSION_REVISION_CONFLICT' });
  });

  it('requires a revision when mutating an existing session', async () => {
    const { service } = setup();
    const first = await service.analyze({ problem: '我要不要换工作？' });
    await expect(
      service.analyze({
        problem: '我要不要换工作？',
        sessionId: first.sessionId,
        clarifications: [{ question: 'x', answer: 'y' }],
      }),
    ).rejects.toMatchObject({ code: 'SESSION_REVISION_REQUIRED', statusCode: 428 });
  });

  it('rejects an expired session', async () => {
    const { service, advance } = setup();
    const first = await service.analyze({ problem: '我要不要换工作？' });
    advance(2000);
    await expect(
      service.analyze({
        problem: '我要不要换工作？',
        sessionId: first.sessionId,
        revision: first.revision,
      }),
    ).rejects.toBeInstanceOf(DecisionSessionError);
  });

  it('keeps a normal answer, skip and completion flow working', async () => {
    const { service } = setup();
    const first = await service.analyze({ problem: '我要不要换工作？' });
    const question = first.clarifications[0]?.question || '';
    const second = await service.analyze({
      problem: '我要不要换工作？',
      sessionId: first.sessionId,
      revision: first.revision,
      clarifications: [{ question, answer: '主要是发展空间。' }],
    });
    expect(second.status).toBe('needs_clarification');
    const third = await service.analyze({
      problem: '我要不要换工作？',
      sessionId: second.sessionId,
      revision: second.revision,
      skipClarification: true,
    });
    expect(third.status).toBe('analyzed');
    expect(third.revision).toBeGreaterThanOrEqual(second.revision);
  });
});
