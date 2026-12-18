import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { createIChingService } from '../../apps/api/src/iching-service.js';
import { createDecisionService } from '../../modules/decision/service.js';
import { createDailyFortuneService } from '../../modules/daily/service.js';

const iching = createIChingService();
const decision = createDecisionService({
  engine: iching.engine,
  knowledge: iching.knowledge,
  client: null,
  model: null,
});
const app = createApp({
  iching,
  decision,
  daily: createDailyFortuneService({ client: null, model: null }),
  chat: null,
});

describe('product API smoke', () => {
  it('serves all four daily dimensions without a model', async () => {
    const response = await request(app).get('/api/daily-fortune/today');
    expect(response.status).toBe(200);
    expect(response.body.data.dimensions).toHaveLength(4);
    expect(response.body.data.source).toBe('baseline');
    expect(response.body.data.keyword).toBeNull();
    expect(response.body.data.tip).toBeNull();
  });

  it('casts and reads a real hexagram through the existing engine', async () => {
    const cast = await request(app).post('/api/iching/cast/random').send({});
    expect(cast.status).toBe(200);
    const data = cast.body.data;
    expect(data.values).toHaveLength(6);
    expect(data.primary.id).toBeGreaterThanOrEqual(1);

    const detail = await request(app).get(`/api/iching/hexagrams/${data.primary.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.binary).toHaveLength(6);
    expect(detail.body.data.judgment.text).toBeTruthy();
  });

  it('serves one authoritative algorithm registry', async () => {
    const response = await request(app).get('/api/algorithms');
    expect(response.status).toBe(200);
    const algorithms = response.body.data.algorithms;
    expect(algorithms.map((item: { id: string }) => item.id)).toEqual([
      'iching',
      'tarot',
      'astrology',
      'bazi',
      'ziwei',
      'qimen',
    ]);
    expect(algorithms.find((item: { id: string }) => item.id === 'iching').available).toBe(true);
    expect(algorithms.filter((item: { available: boolean }) => item.available)).toHaveLength(3);
  });

  it('does not fake chat success when no model is configured', async () => {
    const response = await request(app)
      .post('/api/chat')
      .send({ messages: [{ role: 'user', content: '你好' }] });
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('CHAT_NOT_CONFIGURED');
  });

  it('runs a decision clarification through the API', async () => {
    const first = await request(app).post('/api/decision/analyze').send({
      problem: '我要不要换工作？',
    });
    expect(first.status).toBe(200);
    expect(first.body.data.status).toBe('needs_clarification');
    expect(first.body.data.sessionId).toBeTruthy();
    expect(first.body.data.clarifications[0].question).toBeTruthy();
  });
});
