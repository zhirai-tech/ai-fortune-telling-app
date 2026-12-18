import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import { calculateSeasonalStrength } from '../../modules/bazi/seasonal-strength.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart(date: string, time = '08:00') {
  return createBaziChart({ date, time, timeKnown: true, gender: 'male' }, { now });
}

describe('seasonal strength table', () => {
  it('maps all twelve month branches to the four seasons', () => {
    const expected = {
      寅: '春',
      卯: '春',
      辰: '春',
      巳: '夏',
      午: '夏',
      未: '夏',
      申: '秋',
      酉: '秋',
      戌: '秋',
      亥: '冬',
      子: '冬',
      丑: '冬',
    } as const;
    for (const [branch, season] of Object.entries(expected)) {
      const result = calculateSeasonalStrength({
        monthBranch: branch,
        monthGanZhi: `甲${branch}`,
      });
      expect(result.season).toBe(season);
      expect(result.monthName).toBe(`${branch}月`);
      expect(result.states).toHaveLength(5);
      expect(new Set(result.states.map((item) => item.state)).size).toBe(5);
    }
  });

  it('matches the fixed spring/summer/autumn/winter table', () => {
    const spring = calculateSeasonalStrength({ monthBranch: '寅', monthGanZhi: '丙寅' });
    expect(spring.states.map((item) => [item.element, item.state])).toEqual([
      ['木', '旺'],
      ['火', '相'],
      ['土', '死'],
      ['金', '囚'],
      ['水', '休'],
    ]);

    const summer = calculateSeasonalStrength({ monthBranch: '巳', monthGanZhi: '癸巳' });
    expect(summer.states.map((item) => [item.element, item.state])).toEqual([
      ['木', '休'],
      ['火', '旺'],
      ['土', '相'],
      ['金', '死'],
      ['水', '囚'],
    ]);

    const autumn = calculateSeasonalStrength({ monthBranch: '申', monthGanZhi: '庚申' });
    expect(autumn.states.map((item) => [item.element, item.state])).toEqual([
      ['木', '死'],
      ['火', '囚'],
      ['土', '休'],
      ['金', '旺'],
      ['水', '相'],
    ]);

    const winter = calculateSeasonalStrength({ monthBranch: '子', monthGanZhi: '甲子' });
    expect(winter.states.map((item) => [item.element, item.state])).toEqual([
      ['木', '相'],
      ['火', '死'],
      ['土', '囚'],
      ['金', '休'],
      ['水', '旺'],
    ]);
  });

  it('uses the birth month branch, not the current month or element counts', () => {
    const first = createBaziChart(
      { date: '1986-05-29', time: '00:00', timeKnown: true, gender: 'male' },
      { now: new Date('2026-10-27T12:00:00Z') },
    );
    const second = createBaziChart(
      { date: '1986-05-29', time: '00:00', timeKnown: true, gender: 'female' },
      { now: new Date('2026-01-15T00:00:00Z') },
    );
    expect(first.pillars.month.zhi).toBe('巳');
    expect(first.seasonalStrength.season).toBe('夏');
    expect(second.seasonalStrength).toEqual(first.seasonalStrength);
    expect(first.seasonalStrength.states.find((item) => item.element === '火')?.state).toBe('旺');
    expect(first.seasonalStrength.states.find((item) => item.element === '土')?.state).toBe('相');
  });

  it('changes season at the Li Chun boundary', () => {
    const before = chart('2024-02-04', '16:00');
    const after = chart('2024-02-04', '17:00');
    expect(before.pillars.month.zhi).toBe('丑');
    expect(before.seasonalStrength.season).toBe('冬');
    expect(before.seasonalStrength.states.find((item) => item.element === '水')?.state).toBe('旺');
    expect(after.pillars.month.zhi).toBe('寅');
    expect(after.seasonalStrength.season).toBe('春');
    expect(after.seasonalStrength.states.find((item) => item.element === '木')?.state).toBe('旺');
  });

  it('uses the month branch at Jing Zhe but keeps the spring states', () => {
    const before = chart('2024-03-05', '10:00');
    const after = chart('2024-03-05', '11:00');
    expect(before.pillars.month.zhi).toBe('寅');
    expect(after.pillars.month.zhi).toBe('卯');
    expect(before.seasonalStrength.season).toBe('春');
    expect(after.seasonalStrength.season).toBe('春');
    expect(after.seasonalStrength.states).toEqual(before.seasonalStrength.states);
  });

  it('changes the month branch across the other four checked Jie boundaries', () => {
    const cases = [
      ['2024-06-05', '11:00', '2024-06-05', '13:00', '巳', '午'],
      ['2024-09-07', '10:00', '2024-09-07', '12:00', '申', '酉'],
      ['2024-12-06', '22:00', '2024-12-07', '00:30', '亥', '子'],
      ['2025-01-05', '09:00', '2025-01-05', '11:30', '子', '丑'],
    ] as const;
    for (const [beforeDate, beforeTime, afterDate, afterTime, beforeBranch, afterBranch] of cases) {
      const before = chart(beforeDate, beforeTime);
      const after = chart(afterDate, afterTime);
      expect(before.pillars.month.zhi).toBe(beforeBranch);
      expect(after.pillars.month.zhi).toBe(afterBranch);
      expect(before.seasonalStrength.states).toHaveLength(5);
      expect(after.seasonalStrength.states).toHaveLength(5);
    }
  });

  it('is available for unknown time because the month pillar still exists', () => {
    const unknown = createBaziChart(
      { date: '1990-05-01', timeKnown: false, gender: 'male' },
      { now },
    );
    expect(unknown.pillars.hour).toBeNull();
    expect(unknown.seasonalStrength.available).toBe(true);
    expect(unknown.seasonalStrength.monthBranch).toBe('辰');
    expect(unknown.seasonalStrength.season).toBe('春');
    expect(unknown.seasonalStrength.states).toHaveLength(5);
  });

  it('does not add a strength score or喜用 field', () => {
    const result = chart('1986-05-29').seasonalStrength;
    expect(result).not.toHaveProperty('score');
    expect(result).not.toHaveProperty('strength');
    expect(result.note).toContain('不等于日主整体强弱');
  });
});
