import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import { calculateLiuNian, liChunAt, liuNianGanZhi } from '../../modules/bazi/liunian.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart(gender: 'male' | 'female' = 'male', date = '1990-05-01') {
  return createBaziChart({ date, time: '08:00', timeKnown: true, gender }, { now });
}

describe('bazi liu nian', () => {
  it('calculates multiple years and the 60-year cycle boundary', () => {
    expect(liuNianGanZhi(1984)).toBe('甲子');
    expect(liuNianGanZhi(2024)).toBe('甲辰');
    expect(liuNianGanZhi(2025)).toBe('乙巳');
    expect(liuNianGanZhi(2044)).toBe('甲子');
    expect(liChunAt(2024).toYmdHms()).toContain('2024-02-04');
  });

  it('uses Li Chun as the year switch boundary', () => {
    const before = createBaziChart(
      { date: '2024-02-04', time: '16:00', timeKnown: true, gender: 'male' },
      { now },
    );
    const after = createBaziChart(
      { date: '2024-02-04', time: '17:00', timeKnown: true, gender: 'male' },
      { now },
    );
    expect(before.pillars.year.ganZhi).toBe('癸卯');
    expect(after.pillars.year.ganZhi).toBe('甲辰');
    expect(liuNianGanZhi(2024)).toBe('甲辰');
    const liu2024 = after.liuNian.years.find((item) => item.year === 2024);
    expect(liu2024?.from).toContain('2024-02-04');
    expect(liu2024?.to).toContain('2025-02-03');
  });

  it('provides current active year and selectable range', () => {
    const result = chart().liuNian;
    expect(result).toMatchObject({
      currentYear: 2026,
      currentActiveYear: 2026,
      startYear: 2021,
      endYear: 2041,
    });
    expect(result.years).toHaveLength(21);
    expect(result.years.find((item) => item.year === 2026)?.active).toBe(true);
    expect(result.years.find((item) => item.year === 2026)?.ganZhi).toBe('丙午');
  });

  it('keeps the previous flow year active before Li Chun', () => {
    const base = chart();
    const beforeLiChun = calculateLiuNian({
      now: new Date('2026-01-15T00:00:00Z'),
      daYun: base.daYun,
    });
    expect(beforeLiChun.currentYear).toBe(2026);
    expect(beforeLiChun.currentActiveYear).toBe(2025);
    expect(beforeLiChun.years.find((item) => item.year === 2025)?.active).toBe(true);
    expect(beforeLiChun.years.find((item) => item.year === 2026)?.active).toBe(false);
  });

  it('associates a flow year with the actual dayun interval', () => {
    const result = chart().liuNian;
    const year2024 = result.years.find((item) => item.year === 2024);
    expect(year2024?.daYun).toMatchObject({ index: 4, ganZhi: '甲申' });
    expect(year2024?.association).toBe('inside');

    const year2021 = result.years.find((item) => item.year === 2021);
    expect(year2021?.daYun?.index).toBe(3);
    expect(year2021?.boundaryNote).toContain('大运切换');
  });

  it('reports outside the calculated dayun range instead of forcing an association', () => {
    const base = chart();
    const later = calculateLiuNian({ now: new Date('2100-01-01T00:00:00Z'), daYun: base.daYun });
    const year2095 = later.years.find((item) => item.year === 2095);
    expect(year2095?.association).toBe('outside');
    expect(year2095?.daYun).toBeNull();
    expect(year2095?.reason).toContain('不在');
  });

  it('keeps flow-year calculation available when dayun is unavailable', () => {
    const noGender = createBaziChart(
      { date: '1990-05-01', time: '08:00', timeKnown: true },
      { now },
    );
    expect(noGender.daYun.available).toBe(false);
    expect(noGender.liuNian.available).toBe(true);
    const year = noGender.liuNian.years.find((item) => item.year === 2026);
    expect(year?.ganZhi).toBe('丙午');
    expect(year?.association).toBe('unavailable');
    expect(year?.reason).toContain('性别未填写');
  });
});
