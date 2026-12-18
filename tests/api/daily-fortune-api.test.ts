import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { createDailyFortuneService, localDateKey } from '../../modules/daily/service.js';
import { createFakeChatClient, dailyAiAccent } from '../helpers/daily-ai.js';

function offlineApp() {
  return createApp({ daily: createDailyFortuneService({ client: null, model: null }) });
}

describe('daily fortune HTTP API', () => {
  it('returns the deterministic baseline for today', async () => {
    const response = await request(offlineApp()).get('/api/daily-fortune/today');
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.headers['cache-control']).toBe('no-store');
    const data = response.body.data;
    expect(data.date).toBe(localDateKey(new Date()));
    expect(data.source).toBe('baseline');
    expect(data.available).toBe(false);
    expect(data.keyword).toBeNull();
    expect(data.tip).toBeNull();
    expect(data.dimensions).toHaveLength(4);
    expect(data.dimensions.map((item: { key: string }) => item.key)).toEqual([
      'wealth',
      'health',
      'career',
      'love',
    ]);
  });

  it('accepts an explicit in-range date', async () => {
    const today = localDateKey(new Date());
    const response = await request(offlineApp()).get(`/api/daily-fortune/today?date=${today}`);
    expect(response.status).toBe(200);
    expect(response.body.data.date).toBe(today);
  });

  it('rejects malformed and out-of-range dates', async () => {
    const malformed = await request(offlineApp()).get('/api/daily-fortune/today?date=2026-13-01');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_DATE');

    const outOfRange = await request(offlineApp()).get('/api/daily-fortune/today?date=2020-01-01');
    expect(outOfRange.status).toBe(400);
    expect(outOfRange.body.error.code).toBe('DATE_OUT_OF_RANGE');
  });

  it('is GET only', async () => {
    const response = await request(offlineApp()).post('/api/daily-fortune/today');
    expect(response.status).toBe(405);
    expect(response.headers.allow).toBe('GET');
  });

  it('serves the AI accent once the injected service has warmed', async () => {
    const accent = dailyAiAccent();
    const { client } = createFakeChatClient(JSON.stringify(accent));
    const daily = createDailyFortuneService({ client, model: 'qwen2.5:7b' });
    await daily.warm(localDateKey(new Date()));
    const response = await request(createApp({ daily })).get('/api/daily-fortune/today');
    expect(response.status).toBe(200);
    expect(response.body.data.source).toBe('ai');
    expect(response.body.data.available).toBe(true);
    expect(response.body.data.keyword).toBe(accent.keyword);
    expect(response.body.data.tip).toBe(accent.tip);
    expect(response.body.data.dimensions).toHaveLength(4);
    expect(JSON.stringify(response.body)).not.toContain('http://');
  });

  it('reports daily fortune availability on the health endpoint', async () => {
    const response = await request(offlineApp()).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body.dailyFortune).toEqual({ available: false, model: null });
  });
});
