import { describe, expect, it, vi } from 'vitest';
import { buildBaselineFortune } from '../../modules/daily/content.js';
import { DailyOutputError, parseDailyOutput } from '../../modules/daily/prompt.js';
import { createDailyFortuneService, isDateKey, localDateKey } from '../../modules/daily/service.js';
import { createFakeChatClient, dailyAiAccent } from '../helpers/daily-ai.js';

const TODAY = '2026-10-26';
const FIXED_NOW = new Date(2026, 9, 26, 9, 30, 0);
const now = () => FIXED_NOW;

describe('daily fortune baseline', () => {
  it('is deterministic per date and covers all four dimensions', () => {
    const first = buildBaselineFortune(TODAY, '2026-10-26T00:00:00.000Z');
    const second = buildBaselineFortune(TODAY, '2026-10-26T00:00:00.000Z');
    expect(first).toEqual(second);
    expect(first.source).toBe('baseline');
    expect(first.date).toBe(TODAY);
    expect(first.keyword).toBeNull();
    expect(first.tip).toBeNull();
    expect(first.dimensions.map((dimension) => dimension.key)).toEqual([
      'wealth',
      'health',
      'career',
      'love',
    ]);
    for (const dimension of first.dimensions) {
      expect(dimension.summary.length).toBeGreaterThan(0);
      expect(dimension.do.length).toBeGreaterThan(0);
      expect(dimension.avoid.length).toBeGreaterThan(0);
    }
  });

  it('rotates copy across dates', () => {
    const dates = [
      '2026-10-20',
      '2026-10-21',
      '2026-10-22',
      '2026-10-23',
      '2026-10-24',
      '2026-10-25',
      '2026-10-26',
    ];
    const overalls = new Set(
      dates.map((date) => buildBaselineFortune(date, '2026-10-26T00:00:00.000Z').overall),
    );
    expect(overalls.size).toBeGreaterThan(1);
  });
});

describe('daily date keys', () => {
  it('accepts real calendar dates only', () => {
    expect(isDateKey('2026-10-26')).toBe(true);
    expect(isDateKey('2024-02-29')).toBe(true);
    expect(isDateKey('2026-02-30')).toBe(false);
    expect(isDateKey('2026-13-01')).toBe(false);
    expect(isDateKey('2026-1-1')).toBe(false);
    expect(isDateKey('today')).toBe(false);
  });

  it('formats the local calendar date', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59, 59))).toBe('2026-01-05');
  });
});

describe('daily accent validation', () => {
  it('strips wrapping punctuation from the keyword', () => {
    expect(
      parseDailyOutput('{"keyword":"「守钱」","tip":"今天先保住现金流，别急着出手。"}'),
    ).toEqual({ keyword: '守钱', tip: '今天先保住现金流，别急着出手。' });
  });

  it('rejects absolute claims and missing fields', () => {
    expect(() => parseDailyOutput('{"keyword":"发","tip":"今天一定会发财，放心冲。"}')).toThrow(
      DailyOutputError,
    );
    expect(() => parseDailyOutput('{"keyword":"收着点"}')).toThrow(DailyOutputError);
    expect(() => parseDailyOutput('not json at all')).toThrow(DailyOutputError);
  });
});

describe('daily fortune service', () => {
  it('serves the baseline when no model is configured', async () => {
    const service = createDailyFortuneService({ client: null, model: null, now });
    const fortune = await service.getToday(TODAY);
    expect(service.available).toBe(false);
    expect(service.model).toBeNull();
    expect(fortune.source).toBe('baseline');
    expect((await service.warm(TODAY)).source).toBe('baseline');
  });

  it('answers fast with the baseline, then caches the AI accent', async () => {
    const accent = dailyAiAccent();
    const { client, state } = createFakeChatClient(JSON.stringify(accent));
    const service = createDailyFortuneService({ client, model: 'qwen2.5:7b', now });

    const first = await service.getToday(TODAY);
    expect(first.source).toBe('baseline');
    expect(first.keyword).toBeNull();

    const warmed = await service.warm(TODAY);
    expect(warmed.source).toBe('ai');
    expect(warmed.keyword).toBe(accent.keyword);
    expect(warmed.tip).toBe(accent.tip);
    expect(warmed.dimensions).toEqual(first.dimensions);
    expect(warmed.model).toBe('qwen2.5:7b');
    expect(state.calls).toBe(1);

    const cached = await service.getToday(TODAY);
    expect(cached.source).toBe('ai');
    expect(cached.keyword).toBe(accent.keyword);
    expect(state.calls).toBe(1);
  });

  it('repairs a rejected answer with one corrective retry', async () => {
    const accent = dailyAiAccent();
    const { client, state } = createFakeChatClient('{"keyword":"收着点"}', JSON.stringify(accent));
    const service = createDailyFortuneService({ client, model: 'qwen2.5:7b', now });
    const warmed = await service.warm(TODAY);
    expect(warmed.source).toBe('ai');
    expect(warmed.tip).toBe(accent.tip);
    expect(state.calls).toBe(2);
  });

  it('keeps the baseline and backs off when the accent is rejected twice', async () => {
    const { client, state } = createFakeChatClient('{"keyword":"收着点"}');
    const service = createDailyFortuneService({
      client,
      model: 'qwen2.5:7b',
      now,
      retryAfterMs: 60_000,
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const rejected = await service.warm(TODAY);
      expect(rejected.source).toBe('baseline');
      expect(rejected.keyword).toBeNull();
      expect(rejected.overall).toBe(buildBaselineFortune(TODAY, '').overall);
      expect(state.calls).toBe(2);

      const retried = await service.warm(TODAY);
      expect(retried.source).toBe('baseline');
      expect(state.calls).toBe(2);
    } finally {
      warn.mockRestore();
    }
  });

  it('regenerates the baseline after the local day ends', async () => {
    let current = new Date(2026, 9, 26, 23, 58, 0);
    const service = createDailyFortuneService({
      client: null,
      model: null,
      now: () => current,
    });
    const before = await service.getToday(TODAY);
    expect(before.generatedAt).toBe(new Date(2026, 9, 26, 23, 58, 0).toISOString());

    current = new Date(2026, 9, 27, 0, 2, 0);
    const after = await service.getToday(TODAY);
    expect(after.generatedAt).toBe(new Date(2026, 9, 27, 0, 2, 0).toISOString());
    expect(after.date).toBe(TODAY);
  });
});
