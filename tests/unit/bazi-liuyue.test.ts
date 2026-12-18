import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart(
  gender: 'male' | 'female' | 'unspecified' = 'male',
  date = '1990-05-01',
  time = '08:00',
) {
  return createBaziChart({ date, time, timeKnown: true, gender }, { now });
}

describe('bazi liu yue', () => {
  it('builds 72 months for a bounded six-flow-year window', () => {
    const result = chart().liuYue;
    expect(result.startFlowYear).toBe(2024);
    expect(result.endFlowYear).toBe(2029);
    expect(result.years).toHaveLength(6);
    expect(result.years[0]?.months).toHaveLength(12);
    expect(result.years.flatMap((year) => year.months)).toHaveLength(72);
    expect(result.currentFlowYear).toBe(2026);
    expect(result.currentMonthIndex).toBe(8);
  });

  it('uses the twelve Jie boundaries and five-tiger month stems', () => {
    const year2024 = chart().liuYue.years.find((year) => year.flowYear === 2024);
    expect(year2024?.ganZhi).toBe('甲辰');
    expect(year2024?.months.map((month) => month.ganZhi)).toEqual([
      '丙寅',
      '丁卯',
      '戊辰',
      '己巳',
      '庚午',
      '辛未',
      '壬申',
      '癸酉',
      '甲戌',
      '乙亥',
      '丙子',
      '丁丑',
    ]);
    expect(year2024?.months[10]?.from).toContain('2024-12-06');
    expect(year2024?.months[10]?.to).toContain('2025-01-05');
    expect(year2024?.months[11]?.to).toContain('2025-02-03');
  });

  it('calculates the current active month', () => {
    const current = chart()
      .liuYue.years.find((year) => year.flowYear === 2026)
      ?.months.find((month) => month.active);
    expect(current).toMatchObject({
      monthName: '戌月',
      ganZhi: '戊戌',
      jieName: '寒露',
    });
    expect(current?.from).toContain('2026-10-08');
    expect(current?.to).toContain('2026-11-07');
  });

  it('switches the active month at Li Chun and Jing Zhe', () => {
    const base = { date: '1990-05-01', time: '08:00', timeKnown: true, gender: 'male' } as const;
    const beforeLiChun = createBaziChart(base, {
      now: new Date('2024-02-04T08:00:00Z'), // 16:00 Asia/Shanghai
    });
    const afterLiChun = createBaziChart(base, {
      now: new Date('2024-02-04T09:00:00Z'), // 17:00 Asia/Shanghai
    });
    expect(beforeLiChun.liuYue.currentFlowYear).toBe(2023);
    expect(beforeLiChun.liuYue.currentMonthIndex).toBe(11);
    expect(afterLiChun.liuYue.currentFlowYear).toBe(2024);
    expect(afterLiChun.liuYue.currentMonthIndex).toBe(0);

    const beforeJingZhe = createBaziChart(base, {
      now: new Date('2024-03-05T02:00:00Z'), // 10:00 Asia/Shanghai
    });
    const afterJingZhe = createBaziChart(base, {
      now: new Date('2024-03-05T03:00:00Z'), // 11:00 Asia/Shanghai
    });
    expect(beforeJingZhe.liuYue.currentMonthIndex).toBe(0);
    expect(afterJingZhe.liuYue.currentMonthIndex).toBe(1);
  });

  it('supports the 60-year cycle / five-tiger changes', () => {
    const old = createBaziChart(
      { date: '1980-05-01', time: '08:00', timeKnown: true, gender: 'male' },
      { now: new Date('1986-10-27T12:00:00Z') },
    );
    const year1984 = old.liuYue.years.find((year) => year.flowYear === 1984);
    expect(year1984?.ganZhi).toBe('甲子');
    expect(year1984?.months[0]?.ganZhi).toBe('丙寅');
    expect(year1984?.months[11]?.ganZhi).toBe('丁丑');
  });

  it('shows both dayun segments when a month contains a transition', () => {
    const old = chart('male', '1986-05-29', '00:00');
    const year2029 = old.liuYue.years.find((year) => year.flowYear === 2029);
    const partial = year2029?.months.find((month) => month.dayunStatus === 'partial');
    expect(partial?.boundaryNote).toContain('大运交接');
    expect(partial?.dayunSegments.length).toBe(2);
    expect(partial?.dayunSegments[0]?.ganZhi).not.toBe(partial?.dayunSegments[1]?.ganZhi);
  });

  it('reports out-of-range dayun instead of forcing a month association', () => {
    const base = chart();
    const later = createBaziChart(
      { date: '1990-05-01', time: '08:00', timeKnown: true, gender: 'male' },
      { now: new Date('2100-01-01T00:00:00Z') },
    );
    const month = later.liuYue.years[0]?.months[0];
    expect(month?.dayunStatus).toBe('outside');
    expect(month?.dayunSegments).toHaveLength(0);
    expect(month?.reason).toContain('不在');
    expect(base.daYun.available).toBe(true);
  });

  it('keeps months available but dayun unavailable without time or gender', () => {
    const noTime = createBaziChart(
      { date: '1990-05-01', timeKnown: false, gender: 'male' },
      { now },
    );
    expect(noTime.liuYue.available).toBe(true);
    expect(noTime.liuYue.years[0]?.months[0]?.ganZhi).toBeTruthy();
    expect(noTime.liuYue.years[0]?.months[0]?.dayunStatus).toBe('unavailable');
    expect(noTime.liuYue.years[0]?.months[0]?.reason).toContain('出生时间未知');

    const noGender = createBaziChart(
      { date: '1990-05-01', time: '08:00', timeKnown: true },
      { now },
    );
    expect(noGender.liuYue.years[0]?.months[0]?.dayunStatus).toBe('unavailable');
    expect(noGender.liuYue.years[0]?.months[0]?.reason).toContain('性别未填写');
  });
});
