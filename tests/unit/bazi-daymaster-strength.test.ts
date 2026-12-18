import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import { HIDDEN_STEMS } from '../../modules/bazi/hidden-stems.js';
import { calculateSeasonalStrength } from '../../modules/bazi/seasonal-strength.js';
import {
  analyzeDayMasterStrength,
  strengthConfidenceFor,
  strengthResultFor,
} from '../../modules/bazi/daymaster-strength.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart(date: string, time = '12:00') {
  return createBaziChart({ date, time, timeKnown: true, gender: 'male' }, { now });
}

describe('day master strength model', () => {
  it('finds support and roots in a strong sample', () => {
    const result = chart('2024-11-07').dayMasterStrength;
    expect(result.dayMaster).toMatchObject({ gan: '乙', element: '木', yinYang: '阴' });
    expect(result.monthCommand).toMatchObject({
      monthName: '亥月',
      season: '冬',
      seasonState: '相',
      seasonScore: 2,
    });
    expect(result.scores.total).toBe(5.8);
    expect(result.scores.support).toBe(7.3);
    expect(result.scores.restrain).toBe(1.5);
    expect(result.result).toBe('偏强');
    expect(result.confidence).toBe('high');
    expect(result.rootAnalysis.rootCount).toBe(3);
    expect(result.rootAnalysis.rootWeight).toBe(0.9);
    expect(result.rootAnalysis.roots.map((root) => root.role)).toEqual([
      'middle',
      'middle',
      'middle',
    ]);
  });

  it('finds a weak sample with season and restraint', () => {
    const result = chart('2024-02-04', '17:00').dayMasterStrength;
    expect(result.dayMaster).toMatchObject({ gan: '戊', element: '土' });
    expect(result.monthCommand).toMatchObject({
      monthName: '寅月',
      seasonState: '死',
      seasonScore: -3,
    });
    expect(result.scores.total).toBe(-4.1);
    expect(result.scores.support).toBe(2.9);
    expect(result.scores.restrain).toBe(7);
    expect(result.result).toBe('偏弱');
    expect(result.confidence).toBe('high');
    expect(result.rootAnalysis.rootCount).toBe(3);
  });

  it('classifies a support/restraint conflict as neutral with low confidence', () => {
    const result = chart('1986-05-29', '00:00').dayMasterStrength;
    expect(result.scores.total).toBe(-1.6);
    expect(result.scores.support).toBe(3.4);
    expect(result.scores.restrain).toBe(5);
    expect(result.result).toBe('中和');
    expect(result.confidence).toBe('low');
    expect(result.scores.season).toBe(-2);
    expect(result.rootAnalysis.roots).toHaveLength(1);
    expect(result.rootAnalysis.roots[0]).toMatchObject({
      pillar: 'hour',
      branch: '子',
      gan: '癸',
      role: 'main',
      weight: 0.6,
    });
  });

  it('marks unknown time as lower confidence and lists missing hour factors', () => {
    const result = createBaziChart(
      { date: '1990-05-01', timeKnown: false, gender: 'male' },
      { now },
    ).dayMasterStrength;
    expect(result.scores.total).toBe(0.5);
    expect(result.result).toBe('中和');
    expect(result.confidence).toBe('low');
    expect(result.limitations.join(' ')).toContain('出生时间未知');
    expect(result.limitations.join(' ')).toContain('时柱');
  });

  it('does not change when the current flow year or gender changes', () => {
    const first = createBaziChart(
      { date: '2024-11-07', time: '12:00', timeKnown: true, gender: 'male' },
      { now: new Date('2026-10-27T12:00:00Z') },
    ).dayMasterStrength;
    const second = createBaziChart(
      { date: '2024-11-07', time: '12:00', timeKnown: true, gender: 'female' },
      { now: new Date('2027-06-01T12:00:00Z') },
    ).dayMasterStrength;
    expect(second).toEqual(first);
  });

  it('does not change the existing wuxing counters or seasonal table', () => {
    const result = chart('1986-05-29', '00:00');
    expect(result.wuXing).toEqual({ 木: 1, 火: 2, 土: 0, 金: 1, 水: 4 });
    expect(result.wuXingWithHiddenStems.total).toBe(12);
    expect(result.seasonalStrength.states.find((item) => item.element === '水')).toMatchObject({
      state: '囚',
    });
    expect(result.dayMasterStrength.result).toBe('中和');
  });

  it('uses explicit model weights and exposes its limitations', () => {
    const result = chart('2024-11-07').dayMasterStrength;
    expect(result.methodology).toContain('旺+3');
    expect(result.methodology).toContain('主气0.6');
    expect(result.methodology).toContain('≥+2');
    expect(result.limitations.length).toBeGreaterThanOrEqual(4);
    expect(result.note).toContain('不代表吉凶');
    expect(result).not.toHaveProperty('yongShen');
    expect(result).not.toHaveProperty('pattern');
  });
});

describe('strength rule validation', () => {
  it('maps every day-master element to the correct seasonal state', () => {
    const branches = { 春: '寅', 夏: '巳', 秋: '申', 冬: '亥' } as const;
    const expected = {
      春: { 木: '旺', 火: '相', 水: '休', 金: '囚', 土: '死' },
      夏: { 火: '旺', 土: '相', 木: '休', 水: '囚', 金: '死' },
      秋: { 金: '旺', 水: '相', 土: '休', 火: '囚', 木: '死' },
      冬: { 水: '旺', 木: '相', 金: '休', 土: '囚', 火: '死' },
    } as const;
    const gan = { 木: '甲', 火: '丙', 土: '戊', 金: '庚', 水: '壬' } as const;
    const base = createBaziChart(
      { date: '1986-05-29', time: '00:00', timeKnown: true, gender: 'male' },
      { now },
    );
    for (const [season, branch] of Object.entries(branches) as [keyof typeof branches, string][]) {
      for (const element of ['木', '火', '土', '金', '水'] as const) {
        const synthetic = {
          ...base,
          dayMaster: { gan: gan[element], element },
          seasonalStrength: calculateSeasonalStrength({
            monthBranch: branch,
            monthGanZhi: `甲${branch}`,
          }),
        } as typeof base;
        const result = analyzeDayMasterStrength(synthetic);
        expect(result.monthCommand.seasonState).toBe(expected[season][element]);
      }
    }
  });

  it('keeps hidden stem details aligned with the stage-20 table', () => {
    const sample = chart('1986-05-29', '00:00');
    for (const key of ['year', 'month', 'day', 'hour'] as const) {
      const pillar = sample.pillars[key];
      if (!pillar) continue;
      expect(pillar.hiddenStemDetails.map((item) => item.gan)).toEqual(
        HIDDEN_STEMS[pillar.zhi]?.map((item) => item.gan),
      );
    }
  });

  it('recomputes totals from factor arithmetic rather than hard-coded scores', () => {
    for (const [date, time] of [
      ['2024-11-07', '12:00'],
      ['2024-02-04', '17:00'],
      ['1986-05-29', '00:00'],
    ] as const) {
      const result = chart(date, time).dayMasterStrength;
      const positive = result.factors
        .filter((factor) => factor.effect === 'support')
        .reduce((sum, factor) => sum + factor.contribution, 0);
      const negative = result.factors
        .filter((factor) => factor.effect === 'restrain')
        .reduce((sum, factor) => sum + Math.abs(factor.contribution), 0);
      const total = result.factors.reduce((sum, factor) => sum + factor.contribution, 0);
      expect(result.scores.support).toBeCloseTo(positive, 1);
      expect(result.scores.restrain).toBeCloseTo(negative, 1);
      expect(result.scores.total).toBeCloseTo(total, 1);
      expect(
        result.scores.season + result.scores.visibleStems + result.scores.hiddenStems,
      ).toBeCloseTo(result.scores.total, 1);
    }
  });

  it('applies the declared result and confidence boundaries', () => {
    const resultCases = [
      [-3, '偏弱', 'high'],
      [-2, '偏弱', 'medium'],
      [-1.999, '中和', 'low'],
      [0, '中和', 'low'],
      [1.999, '中和', 'low'],
      [2, '偏强', 'medium'],
      [3, '偏强', 'high'],
    ] as const;
    for (const [total, expectedResult, expectedConfidence] of resultCases) {
      expect(strengthResultFor(total)).toBe(expectedResult);
      expect(strengthConfidenceFor(total, false)).toBe(expectedConfidence);
    }
    expect(strengthConfidenceFor(3, true)).toBe('low');
    expect(strengthConfidenceFor(5.8, true)).toBe('low');
  });
});
