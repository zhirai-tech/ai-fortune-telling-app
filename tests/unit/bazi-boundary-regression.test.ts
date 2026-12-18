import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import { inspectBaziHistorySchema } from '../../modules/bazi/history-schema.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart(
  date: string,
  time = '12:00',
  options: { timeKnown?: boolean; gender?: 'male' | 'female' } = {},
) {
  return createBaziChart(
    {
      date,
      time,
      timeKnown: options.timeKnown ?? true,
      gender: options.gender ?? 'male',
    },
    { now },
  );
}

describe('bazi calculation boundary regression', () => {
  it('switches the year pillar at Li Chun with minute-level windows', () => {
    const before2024 = chart('2024-02-04', '15:00');
    const after2024 = chart('2024-02-04', '17:00');
    expect(before2024.pillars.year.ganZhi).toBe('癸卯');
    expect(before2024.pillars.month.zhi).toBe('丑');
    expect(after2024.pillars.year.ganZhi).toBe('甲辰');
    expect(after2024.pillars.month.zhi).toBe('寅');

    const before2025 = chart('2025-02-03', '21:00');
    const after2025 = chart('2025-02-03', '23:00');
    expect(before2025.pillars.year.ganZhi).toBe('甲辰');
    expect(before2025.pillars.month.zhi).toBe('丑');
    expect(after2025.pillars.year.ganZhi).toBe('乙巳');
    expect(after2025.pillars.month.zhi).toBe('寅');
  });

  it('switches all twelve Jie month branches before and after the term', () => {
    const cases = [
      ['2024-02-04', '15:00', '2024-02-04', '17:00', '丑', '寅'],
      ['2024-03-05', '09:00', '2024-03-05', '11:00', '寅', '卯'],
      ['2024-04-04', '14:00', '2024-04-04', '16:00', '卯', '辰'],
      ['2024-05-05', '07:00', '2024-05-05', '09:00', '辰', '巳'],
      ['2024-06-05', '11:00', '2024-06-05', '13:00', '巳', '午'],
      ['2024-07-06', '21:00', '2024-07-06', '23:00', '午', '未'],
      ['2024-08-07', '07:00', '2024-08-07', '09:00', '未', '申'],
      ['2024-09-07', '10:00', '2024-09-07', '12:00', '申', '酉'],
      ['2024-10-08', '01:00', '2024-10-08', '04:00', '酉', '戌'],
      ['2024-11-07', '05:00', '2024-11-07', '07:00', '戌', '亥'],
      ['2024-12-06', '22:00', '2024-12-07', '01:00', '亥', '子'],
      ['2025-01-05', '09:00', '2025-01-05', '11:30', '子', '丑'],
    ] as const;
    for (const [beforeDate, beforeTime, afterDate, afterTime, before, after] of cases) {
      expect(chart(beforeDate, beforeTime).pillars.month.zhi).toBe(before);
      expect(chart(afterDate, afterTime).pillars.month.zhi).toBe(after);
    }
  });

  it('uses the configured 子初 23:00 day boundary', () => {
    const before = chart('2024-01-01', '22:59');
    const after = chart('2024-01-01', '23:00');
    expect(before.pillars.day.ganZhi).toBe('甲子');
    expect(before.pillars.hour?.ganZhi).toBe('乙亥');
    expect(after.pillars.day.ganZhi).toBe('乙丑');
    expect(after.pillars.hour?.ganZhi).toBe('丙子');
  });

  it('keeps the independently checked 1990 Da Yun start and interval', () => {
    const c = chart('1990-05-01', '08:00');
    expect(c.daYun.available).toBe(true);
    expect(c.daYun.direction).toBe('forward');
    expect(c.daYun.startAge).toEqual({ years: 1, months: 7, days: 2, hours: 23 });
    expect(c.daYun.startAt).toBe('1991-12-04 07:00:00');
    expect(c.daYun.steps[3]).toMatchObject({
      index: 4,
      ganZhi: '甲申',
      startAt: '2021-12-04',
      endAt: '2031-12-03',
    });
    const y2021 = c.liuNian.years.find((item) => item.year === 2021);
    expect(y2021?.daYun?.index).toBe(3);
    expect(y2021?.boundaryNote).toContain('大运切换');
  });

  it('uses Li Chun for flow-year boundaries', () => {
    const c = chart('2024-11-07', '12:00');
    const y2024 = c.liuNian.years.find((item) => item.year === 2024);
    expect(y2024?.ganZhi).toBe('甲辰');
    expect(y2024?.from).toBe('2024-02-04 16:27:07');
    expect(y2024?.to).toBe('2025-02-03 22:10:28');
  });

  it('attributes 子月/丑月 across the Gregorian year to the correct flow year', () => {
    const c = chart('1990-05-01', '08:00');
    const y2024 = c.liuYue.years.find((item) => item.flowYear === 2024);
    expect(y2024?.months[10]).toMatchObject({
      monthName: '子月',
      ganZhi: '丙子',
      from: '2024-12-06 23:17:03',
      to: '2025-01-05 10:32:47',
    });
    expect(y2024?.months[11]).toMatchObject({
      monthName: '丑月',
      ganZhi: '丁丑',
      from: '2025-01-05 10:32:47',
      to: '2025-02-03 22:10:28',
    });
  });

  it('keeps partial chart behavior when time is unknown', () => {
    const c = chart('1990-05-01', '12:00', { timeKnown: false });
    expect(c.pillars.hour).toBeNull();
    expect(c.wuXingStats.total).toBe(6);
    expect(c.wuXingWithHiddenStems.total).toBe(11);
    expect(c.seasonalStrength.available).toBe(true);
    expect(c.dayMasterStrength.confidence).toBe('low');
    expect(c.daYun.available).toBe(false);
    expect(c.liuNian.available).toBe(true);
    expect(c.liuYue.available).toBe(true);
    expect(c.schemaVersion).toBe(1);
  });

  it('keeps schema compatibility and old unversioned history behavior', () => {
    const current = chart('2024-11-07', '12:00');
    expect(inspectBaziHistorySchema(current).classification).toBe('current');
    const legacy = { ...current } as Record<string, unknown>;
    delete legacy.schemaVersion;
    const result = inspectBaziHistorySchema(legacy);
    expect(result.classification).toBe('legacy-compatible');
    expect(result.safeToRead).toBe(true);
  });
});
