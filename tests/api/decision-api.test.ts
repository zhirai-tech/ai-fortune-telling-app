import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { createIChingService } from '../../apps/api/src/iching-service.js';
import { createDecisionService } from '../../modules/decision/service.js';

const iching = createIChingService();
const decision = createDecisionService({
  engine: iching.engine,
  knowledge: iching.knowledge,
  client: null,
  model: null,
});
const app = createApp({ iching, decision, chat: null });

describe('decision HTTP API', () => {
  it('returns a clarification response', async () => {
    const response = await request(app).post('/api/decision/analyze').send({
      problem: '我要不要换工作？',
    });
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('needs_clarification');
    expect(response.body.data.clarifications).toHaveLength(1);
  });

  it('returns a local analyzed report with skipped clarification', async () => {
    const response = await request(app).post('/api/decision/analyze').send({
      problem: '接受现在这份工作还是继续等新机会？',
      skipClarification: true,
    });
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('analyzed');
    expect(response.body.data.meta.source).toBe('local');
    expect(response.body.data.analysis.options).toHaveLength(2);
  });

  it('continues a multi-round session without repeating questions', async () => {
    const first = await request(app).post('/api/decision/analyze').send({
      problem: '我要不要换工作？',
    });
    expect(first.status).toBe(200);
    const sessionId = first.body.data.sessionId;
    const q1 = first.body.data.clarifications[0]?.question;
    expect(sessionId).toBeTruthy();

    const second = await request(app)
      .post('/api/decision/analyze')
      .send({
        problem: '我要不要换工作？',
        sessionId,
        revision: first.body.data.revision,
        clarifications: [{ question: q1, answer: '主要是发展空间。' }],
      });
    expect(second.body.data.status).toBe('needs_clarification');
    expect(second.body.data.clarifications[0]?.question).not.toBe(q1);

    const secondQuestion = second.body.data.clarifications[0]?.question;
    const third = await request(app)
      .post('/api/decision/analyze')
      .send({
        problem: '我要不要换工作？',
        sessionId,
        revision: second.body.data.revision,
        clarifications: [{ question: secondQuestion, answer: '希望一年内有变化。' }],
      });
    expect(third.body.data.status).toBe('needs_clarification');

    const thirdQuestion = third.body.data.clarifications[0]?.question;
    const final = await request(app)
      .post('/api/decision/analyze')
      .send({
        problem: '我要不要换工作？',
        sessionId,
        revision: third.body.data.revision,
        clarifications: [{ question: thirdQuestion, answer: '三个月内决定。' }],
      });
    expect(final.body.data.status).toBe('analyzed');
    expect(final.body.data.sessionId).toBe(sessionId);
    expect(final.body.data.askedQuestions.length).toBe(3);
  });

  it('returns 409 with the current revision for a stale write', async () => {
    const first = await request(app).post('/api/decision/analyze').send({
      problem: '我要不要换工作？',
    });
    const question = first.body.data.clarifications[0]?.question;
    const base = {
      problem: '我要不要换工作？',
      sessionId: first.body.data.sessionId,
      revision: first.body.data.revision,
    };
    const applied = await request(app)
      .post('/api/decision/analyze')
      .send({ ...base, clarifications: [{ question, answer: '主要是发展空间。' }] });
    expect(applied.status).toBe(200);

    const stale = await request(app)
      .post('/api/decision/analyze')
      .send({ ...base, clarifications: [{ question, answer: '迟到的回答。' }] });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('SESSION_REVISION_CONFLICT');
    expect(stale.body.error.details.revision).toBeGreaterThan(first.body.data.revision);
  });

  it('rejects an empty problem', async () => {
    const response = await request(app).post('/api/decision/analyze').send({ problem: '  ' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_REQUEST_BODY');
  });

  it('is POST only', async () => {
    const response = await request(app).get('/api/decision/analyze');
    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('POST');
  });
});
