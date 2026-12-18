import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import { BaziError } from '../../modules/bazi/errors.js';

function pillars(chart: ReturnType<typeof createBaziChart>) {
  return {
    year: chart.pillars.year.ganZhi,
    month: chart.pillars.month.ganZhi,
    day: chart.pillars.day.ganZhi,
    hour: chart.pillars.hour?.ganZhi ?? null,
  };
}

describe('bazi engine', () => {
  it('matches the lunar-typescript README sample', () => {
    const chart = createBaziChart({
      date: '1986-05-29',
      time: '00:00',
      timeKnown: true,
    });
    expect(pillars(chart)).toEqual({
      year: '丙寅',
      month: '癸巳',
      day: '癸酉',
      hour: '壬子',
    });
    expect(chart.lunar).toMatchObject({ year: 1986, month: 4, day: 21 });
    expect(chart.dayMaster).toEqual({ gan: '癸', element: '水' });
  });

  it('uses the Li Chun boundary for year and month pillars', () => {
    const before = createBaziChart({
      date: '2024-02-04',
      time: '16:00',
      timeKnown: true,
    });
    const after = createBaziChart({
      date: '2024-02-04',
      time: '17:00',
      timeKnown: true,
    });
    expect(pillars(before)).toMatchObject({ year: '癸卯', month: '乙丑' });
    expect(pillars(after)).toMatchObject({ year: '甲辰', month: '丙寅' });
  });

  it('uses the Jing Zhe boundary for the month pillar', () => {
    const before = createBaziChart({
      date: '2024-03-05',
      time: '10:00',
      timeKnown: true,
    });
    const after = createBaziChart({
      date: '2024-03-05',
      time: '11:00',
      timeKnown: true,
    });
    expect(pillars(before).month).toBe('丙寅');
    expect(pillars(after).month).toBe('丁卯');
  });

  it('changes the day pillar at 23:00 (子初换日)', () => {
    const before = createBaziChart({
      date: '2024-01-01',
      time: '22:59',
      timeKnown: true,
    });
    const after = createBaziChart({
      date: '2024-01-01',
      time: '23:00',
      timeKnown: true,
    });
    expect(pillars(before)).toEqual({
      year: '癸卯',
      month: '甲子',
      day: '甲子',
      hour: '乙亥',
    });
    expect(pillars(after)).toEqual({
      year: '癸卯',
      month: '甲子',
      day: '乙丑',
      hour: '丙子',
    });
  });

  it('does not invent an hour pillar when time is unknown', () => {
    const chart = createBaziChart({ date: '1990-05-01', timeKnown: false });
    expect(chart.input.timeKnown).toBe(false);
    expect(chart.input.time).toBeNull();
    expect(chart.pillars.hour).toBeNull();
    expect(chart.pillars.day.ganZhi).toBe('丙寅');
    expect(chart.warnings[0]).toContain('未提供出生时间');
  });

  it('rejects invalid dates and unsupported timezones', () => {
    expect(() => createBaziChart({ date: '2024-02-30', timeKnown: false })).toThrow(BaziError);
    expect(() =>
      createBaziChart({
        date: '2024-01-01',
        timeKnown: true,
        time: '24:00',
      }),
    ).toThrow(BaziError);
    expect(() =>
      createBaziChart({
        date: '2024-01-01',
        timeKnown: false,
        timezone: 'America/New_York',
      }),
    ).toThrow(BaziError);
  });

  it('marks historical China DST without converting it', () => {
    const chart = createBaziChart({
      date: '1988-07-01',
      time: '08:00',
      timeKnown: true,
    });
    expect(chart.input.timezone).toBe('Asia/Shanghai');
    expect(chart.warnings.join('\n')).toContain('夏令时');
  });

  it('saves profile fields and provides explicit wuxing statistics', () => {
    const chart = createBaziChart({
      date: '1990-05-01',
      time: '08:00',
      timeKnown: true,
      gender: 'female',
      birthplace: '上海',
      country: '中国',
    });
    expect(chart.input).toMatchObject({
      gender: 'female',
      birthplace: '上海',
      country: '中国',
      timePrecision: 'minute',
      timezone: 'Asia/Shanghai',
    });
    expect(chart.wuXingStats.scope).toContain('不含藏干');
    expect(chart.wuXingStats.strength).toBe('not_judged');
    const total = Object.values(chart.wuXing).reduce((sum, count) => sum + count, 0);
    expect(chart.wuXingStats.total).toBe(total);
    expect(
      Object.values(chart.wuXingStats.percent).reduce((sum, value) => sum + value, 0),
    ).toBeCloseTo(100, 1);
  });

  it('defaults missing profile fields without breaking old inputs', () => {
    const chart = createBaziChart({ date: '1990-05-01', timeKnown: false });
    expect(chart.input.gender).toBe('unspecified');
    expect(chart.input.birthplace).toBeNull();
    expect(chart.input.country).toBeNull();
    expect(chart.input.timePrecision).toBe('unknown');
  });

  it('records the fixed rule set', () => {
    const chart = createBaziChart({
      date: '2024-01-01',
      time: '12:00',
      timeKnown: true,
      timezone: 'UTC+8',
    });
    expect(chart.rules).toMatchObject({
      calendar: '公历',
      yearBoundary: '立春',
      monthBoundary: '十二节',
      dayBoundary: '子初 23:00 换日',
      sect: 1,
      trueSolarTime: false,
      lunarInput: false,
    });
  });
});
