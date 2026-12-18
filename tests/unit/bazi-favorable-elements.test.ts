import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import { analyzeFavorableElements } from '../../modules/bazi/favorable-elements.js';
import { calculateSeasonalStrength } from '../../modules/bazi/seasonal-strength.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart(date: string, time = '12:00') {
  return createBaziChart({ date, time, timeKnown: true, gender: 'male' }, { now });
}

describe('favorable elements candidate rules', () => {
  it('uses support direction for a weak day master', () => {
    const result = chart('2024-02-04', '17:00').favorableElements;
    expect(result.dayMaster).toMatchObject({ element: '土', strength: '偏弱' });
    expect(result.direction).toBe('support');
    expect(result.favorableCandidates.map((item) => item.element).sort()).toEqual(['土', '火']);
    expect(result.avoidCandidates.map((item) => item.element).sort()).toEqual(['木', '水', '金']);
    expect(result.final.status).toBe('disputed');
    expect(result.final.useGod).toBeNull();
    expect(result.final.joyGod).toBeNull();
    expect(result.final.status).not.toBe('rule-candidates');
  });

  it('uses drain/control direction for a strong day master', () => {
    const result = chart('2024-11-07').favorableElements;
    expect(result.dayMaster).toMatchObject({ element: '木', strength: '偏强' });
    expect(result.direction).toBe('drain-control');
    expect(result.favorableCandidates.map((item) => item.element).sort()).toEqual([
      '土',
      '火',
      '金',
    ]);
    expect(result.avoidCandidates.map((item) => item.element).sort()).toEqual(['木', '水']);
    expect(result.final.status).toBe('rule-candidates');
    expect(result.final.useGod).toBeNull();
    expect(result.final.status).not.toBe('insufficient');
  });

  it('does not force a direction for a neutral day master', () => {
    const result = chart('1986-05-29', '00:00').favorableElements;
    expect(result.dayMaster.strength).toBe('中和');
    expect(result.direction).toBe('undetermined');
    expect(result.favorableCandidates).toHaveLength(0);
    expect(result.avoidCandidates).toHaveLength(0);
    expect(result.candidates.every((item) => item.status === 'uncertain')).toBe(true);
    expect(result.final.status).toBe('insufficient');
    expect(result.missingInfo.join(' ')).toContain('中和');
  });

  it('keeps candidates available with low confidence for unknown time', () => {
    const result = createBaziChart(
      { date: '1990-05-01', timeKnown: false, gender: 'male' },
      { now },
    ).favorableElements;
    expect(result.dayMaster.strength).toBe('中和');
    expect(result.final.status).toBe('insufficient');
    expect(result.confidence).toBe('low');
    expect(result.missingInfo.join(' ')).toContain('出生时间未知');
  });

  it('maps all five elements to support/drain/spend/restrain', () => {
    const base = chart('2024-11-07');
    const expected = {
      木: {
        木: ['比劫', 'support'],
        火: ['食伤', 'drain'],
        土: ['财星', 'spend'],
        金: ['官杀', 'restrain'],
        水: ['印星', 'support'],
      },
      火: {
        木: ['印星', 'support'],
        火: ['比劫', 'support'],
        土: ['食伤', 'drain'],
        金: ['财星', 'spend'],
        水: ['官杀', 'restrain'],
      },
      土: {
        木: ['官杀', 'restrain'],
        火: ['印星', 'support'],
        土: ['比劫', 'support'],
        金: ['食伤', 'drain'],
        水: ['财星', 'spend'],
      },
      金: {
        木: ['财星', 'spend'],
        火: ['官杀', 'restrain'],
        土: ['印星', 'support'],
        金: ['比劫', 'support'],
        水: ['食伤', 'drain'],
      },
      水: {
        木: ['食伤', 'drain'],
        火: ['财星', 'spend'],
        土: ['官杀', 'restrain'],
        金: ['印星', 'support'],
        水: ['比劫', 'support'],
      },
    } as const;
    const gan = { 木: '乙', 火: '丁', 土: '己', 金: '辛', 水: '癸' } as const;
    for (const [dayElement, relations] of Object.entries(expected)) {
      const synthetic = {
        ...base,
        dayMaster: { gan: gan[dayElement as keyof typeof gan], element: dayElement },
      };
      const result = analyzeFavorableElements(synthetic);
      for (const [element, expectedRelation] of Object.entries(relations)) {
        const candidate = result.candidates.find((item) => item.element === element);
        expect([candidate?.relation, candidate?.effect]).toEqual(expectedRelation);
      }
    }
  });

  it('reads candidate seasonal states from the existing seasonal table', () => {
    const base = chart('2024-11-07');
    const expected = {
      春: { 木: '旺', 火: '相', 土: '死', 金: '囚', 水: '休' },
      夏: { 木: '休', 火: '旺', 土: '相', 金: '死', 水: '囚' },
      秋: { 木: '死', 火: '囚', 土: '休', 金: '旺', 水: '相' },
      冬: { 木: '相', 火: '死', 土: '囚', 金: '休', 水: '旺' },
    } as const;
    const branches = { 春: '寅', 夏: '巳', 秋: '申', 冬: '亥' } as const;
    for (const [season, branch] of Object.entries(branches)) {
      const synthetic = {
        ...base,
        seasonalStrength: calculateSeasonalStrength({
          monthBranch: branch,
          monthGanZhi: `甲${branch}`,
        }),
      };
      const result = analyzeFavorableElements(synthetic);
      for (const [element, state] of Object.entries(expected[season as keyof typeof expected])) {
        expect(result.candidates.find((item) => item.element === element)?.seasonState).toBe(state);
      }
    }
  });

  it('flags an abundant favorable element as a conflict', () => {
    const result = chart('2024-02-04', '17:00').favorableElements;
    const earth = result.favorableCandidates.find((item) => item.element === '土');
    expect(earth).toBeDefined();
    expect(earth?.conflicts.length).toBeGreaterThan(0);
    expect(result.conflicts.join(' ')).toContain('土');
    expect(result.final.status).toBe('disputed');
  });

  it('flags climate conflict without letting it override the favorable direction', () => {
    const base = chart('2024-11-07');
    const synthetic = {
      ...base,
      dayMaster: { gan: '壬', element: '水' },
      dayMasterStrength: { ...base.dayMasterStrength, result: '偏强' as const },
      seasonalStrength: calculateSeasonalStrength({
        monthBranch: '巳',
        monthGanZhi: '己巳',
      }),
    };
    const result = analyzeFavorableElements(synthetic);
    const fire = result.candidates.find((item) => item.element === '火');
    expect(fire?.status).toBe('favorable');
    expect(fire?.climateRelation).toBe('opposes');
    expect(fire?.conflicts.join(' ')).toContain('调候参考');
    expect(result.final.status).toBe('disputed');
    expect(result.climateReference.applied).toBe(false);
    expect(result.favorableCandidates.map((item) => item.element)).toContain('火');
  });

  it('does not use stage20/21 fields as a hidden score and keeps them unchanged', () => {
    const result = chart('2024-11-07');
    expect(result.favorableElements).not.toHaveProperty('score');
    expect(result.favorableElements).not.toHaveProperty('totalScore');
    expect(result.dayMasterStrength.scores.total).toBe(5.8);
    expect(result.wuXingWithHiddenStems.total).toBe(13);
    expect(result.seasonalStrength.states.find((item) => item.element === '木')?.state).toBe('相');
  });

  it('is deterministic for the same chart', () => {
    const first = chart('2024-11-07').favorableElements;
    const second = chart('2024-11-07').favorableElements;
    expect(second).toEqual(first);
  });
});
