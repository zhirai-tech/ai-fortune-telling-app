import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { createBaziService } from '../../modules/bazi/service.js';
import type { ChatClient, ChatMessage } from '../../modules/iching/agent/types.js';

class FakeClient implements ChatClient {
  async chat(model: string, _messages: readonly ChatMessage[]) {
    return {
      content: JSON.stringify({
        summary: '排盘整体结构。',
        dimensions: [{ title: '日主', content: '日主丙火。' }],
        advice: '先观察。',
        limitations: [],
      }),
      model,
      elapsedMs: 10,
    };
  }
}

const bazi = createBaziService({ client: new FakeClient(), model: 'qwen2.5:7b' });
const app = createApp({ bazi });

describe('bazi HTTP API', () => {
  it('charts a real four-pillar result', async () => {
    const response = await request(app).post('/api/bazi/chart').send({
      date: '1986-05-29',
      time: '00:00',
      timeKnown: true,
      timezone: 'Asia/Shanghai',
      gender: 'female',
      birthplace: '上海',
      country: '中国',
    });
    expect(response.status).toBe(200);
    expect(response.body.data.schemaVersion).toBe(1);
    expect(response.body.data.pillars.year.ganZhi).toBe('丙寅');
    expect(response.body.data.pillars.month.ganZhi).toBe('癸巳');
    expect(response.body.data.pillars.day.ganZhi).toBe('癸酉');
    expect(response.body.data.pillars.hour.ganZhi).toBe('壬子');
    expect(response.body.data.input).toMatchObject({
      gender: 'female',
      birthplace: '上海',
      country: '中国',
      timePrecision: 'minute',
    });
    expect(response.body.data.wuXingStats.strength).toBe('not_judged');
    expect(response.body.data.pillars.month.hiddenStemDetails).toHaveLength(3);
    expect(response.body.data.wuXingWithHiddenStems.total).toBe(12);
    expect(response.body.data.wuXingWithHiddenStems.counts).toMatchObject({
      火: 3,
      土: 2,
    });
    expect(response.body.data.seasonalStrength).toMatchObject({
      monthBranch: '巳',
      season: '夏',
      monthName: '巳月',
    });
    expect(response.body.data.dayMasterStrength).toMatchObject({
      dayMaster: { gan: '癸', element: '水' },
      result: '中和',
      confidence: 'low',
    });
    expect(response.body.data.dayMasterStrength.scores.total).toBe(-1.6);
    expect(response.body.data.favorableElements.final.status).toBe('insufficient');
    expect(response.body.data.favorableElements.final.useGod).toBeNull();
    expect(response.body.data.favorableElements.final.joyGod).toBeNull();
    expect(response.body.data.patternAnalysis).toMatchObject({
      final: { status: 'rule-satisfied', primary: '正财格' },
      confidence: 'high',
    });
    expect(response.body.data.patternAnalysis.monthHiddenStems[0]).toMatchObject({
      gan: '丙',
      tenGod: '正财',
      transparent: true,
    });
    expect(response.body.data.overallInterpretation.status).toBe('complete');
    expect(response.body.data.overallInterpretation.overview.dayMaster.gan).toBe('癸');
    expect(response.body.data.overallInterpretation.favorable.useGod).toBeNull();
    expect(response.body.data.overallInterpretation.favorable.joyGod).toBeNull();
    expect(response.body.data.overallInterpretation.pattern.finalStatus).toBe('rule-satisfied');
    expect(
      response.body.data.seasonalStrength.states.find(
        (item: { element: string }) => item.element === '火',
      )?.state,
    ).toBe('旺');
    expect(response.body.data.daYun.available).toBe(true);
    expect(response.body.data.daYun.direction).toBe('backward');
    expect(response.body.data.daYun.steps).toHaveLength(10);
    expect(response.body.data.liuNian.available).toBe(true);
    expect(response.body.data.liuNian.years).toHaveLength(21);
    expect(
      response.body.data.liuNian.years.find((item: { year: number }) => item.year === 2026),
    ).toMatchObject({ ganZhi: '丙午', active: true });
  });

  it('does not invent an hour pillar and interprets by chart id', async () => {
    const chart = await request(app)
      .post('/api/bazi/chart')
      .send({ date: '1990-05-01', timeKnown: false });
    expect(chart.status).toBe(200);
    expect(chart.body.data.pillars.hour).toBeNull();
    expect(chart.body.data.pillars.day.hiddenStemDetails.length).toBeGreaterThan(0);
    expect(chart.body.data.wuXingWithHiddenStems.total).toBe(11);
    expect(chart.body.data.seasonalStrength).toMatchObject({
      monthBranch: '辰',
      season: '春',
      available: true,
    });
    expect(chart.body.data.dayMasterStrength).toMatchObject({
      dayMaster: { gan: '丙', element: '火' },
      result: '中和',
      confidence: 'low',
    });
    expect(chart.body.data.dayMasterStrength.limitations.join(' ')).toContain('出生时间未知');
    expect(chart.body.data.daYun.available).toBe(false);
    expect(chart.body.data.daYun.reason).toContain('出生时间未知');
    expect(chart.body.data.liuNian.available).toBe(true);
    expect(
      chart.body.data.liuNian.years.find((item: { year: number }) => item.year === 2026)
        ?.association,
    ).toBe('unavailable');
    expect(chart.body.data.liuYue.available).toBe(true);
    expect(chart.body.data.liuYue.years[0].months[0].dayunStatus).toBe('unavailable');
    const id = chart.body.data.id as string;
    const interpretation = await request(app)
      .post('/api/bazi/interpret')
      .send({ chartId: id, question: '看看工作' });
    expect(interpretation.status).toBe(200);
    expect(interpretation.body.data.chartId).toBe(id);

    const missing = await request(app)
      .post('/api/bazi/interpret')
      .send({ chartId: 'bazi-missing' });
    expect(missing.status).toBe(410);
    expect(missing.body.error.code).toBe('BAZI_CHART_NOT_FOUND');
  });

  it('rejects invalid date, lunar input and unsupported timezone', async () => {
    const date = await request(app)
      .post('/api/bazi/chart')
      .send({ date: '2024-02-30', timeKnown: false });
    expect(date.status).toBe(400);
    expect(date.body.error.code).toBe('BAZI_INVALID_DATE');

    const lunar = await request(app)
      .post('/api/bazi/chart')
      .send({ date: '2024-02-30', timeKnown: false, calendar: 'lunar' });
    expect(lunar.status).toBe(400);
    expect(lunar.body.error.code).toBe('BAZI_LUNAR_NOT_SUPPORTED');

    const timezone = await request(app)
      .post('/api/bazi/chart')
      .send({ date: '1990-05-01', timeKnown: false, timezone: 'America/New_York' });
    expect(timezone.status).toBe(400);
    expect(timezone.body.error.code).toBe('BAZI_UNSUPPORTED_TIMEZONE');
  });

  it('is POST-only and reports health', async () => {
    const get = await request(app).get('/api/bazi/chart');
    expect(get.status).toBe(405);
    expect(get.headers.allow).toBe('POST');

    const health = await request(app).get('/api/health');
    expect(health.body.bazi.available).toBe(true);
    expect(health.body.bazi.interpretationAvailable).toBe(true);
  });
});

describe('bazi history consistency API', () => {
  it('checks a saved current record without regenerating it', async () => {
    const chart = await request(app).post('/api/bazi/chart').send({
      date: '2024-11-07',
      time: '12:00',
      timeKnown: true,
      gender: 'male',
    });
    const response = await request(app)
      .post('/api/bazi/consistency')
      .send({ record: chart.body.data });
    expect(response.status).toBe(200);
    expect(response.body.data.schema.classification).toBe('current');
    expect(response.body.data.consistency.status).toBe('ok');
    expect(response.body.data.consistency.issues).toEqual([]);
    expect(response.body.data.consistency.checkedSources).toContain('chart.dayMaster');
  });

  it('returns an inconsistency while keeping the record available', async () => {
    const chart = await request(app).post('/api/bazi/chart').send({
      date: '2024-11-07',
      time: '12:00',
      timeKnown: true,
      gender: 'male',
    });
    const record = structuredClone(chart.body.data);
    record.dayMaster.gan = '甲';
    const response = await request(app).post('/api/bazi/consistency').send({ record });
    expect(response.status).toBe(200);
    expect(response.body.data.schema.classification).toBe('current');
    expect(response.body.data.consistency.status).toBe('inconsistent');
    expect(
      response.body.data.consistency.issues.some(
        (item: { id: string }) => item.id === 'DAY_MASTER_GAN_MISMATCH',
      ),
    ).toBe(true);
  });

  it('runs schema guard before content consistency for unsupported versions', async () => {
    const chart = await request(app).post('/api/bazi/chart').send({
      date: '2024-11-07',
      time: '12:00',
      timeKnown: true,
      gender: 'male',
    });
    const record = structuredClone(chart.body.data);
    record.schemaVersion = 2;
    const response = await request(app).post('/api/bazi/consistency').send({ record });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('BAZI_HISTORY_SCHEMA_INVALID');
    expect(response.body.error.details.classification).toBe('unsupported-version');
    expect(response.body.data).toBeUndefined();
  });

  it('rejects an invalid consistency request body', async () => {
    const response = await request(app).post('/api/bazi/consistency').send({});
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('BAZI_HISTORY_SCHEMA_INVALID');
  });
});
