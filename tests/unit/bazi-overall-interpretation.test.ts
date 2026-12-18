import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import { analyzeOverallInterpretation } from '../../modules/bazi/overall-interpretation.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart(date: string, time = '12:00') {
  return createBaziChart({ date, time, timeKnown: true, gender: 'male' }, { now });
}

describe('overall structured interpretation', () => {
  it('integrates all available structured results', () => {
    const result = chart('2024-11-07').overallInterpretation;
    expect(result.status).toBe('complete');
    expect(result.generatedFrom).toEqual({
      dayMasterStrength: true,
      favorableElements: true,
      patternAnalysis: true,
      timeKnown: true,
    });
    expect(result.overview.dayMaster).toMatchObject({ gan: '乙', element: '木', yinYang: '阴' });
    expect(result.overview.month).toMatchObject({ name: '亥月', season: '冬', seasonState: '相' });
    expect(result.overview.statistics).toMatchObject({ originalTotal: 8, hiddenTotal: 13 });
    expect(result.strength?.summary).toContain('偏强');
    expect(result.strength?.summary).toContain('5.8');
    expect(result.favorable?.useGod).toBeNull();
    expect(result.favorable?.joyGod).toBeNull();
    expect(result.favorable?.candidates).toEqual(['火（食伤）', '土（财星）', '金（官杀）']);
    expect(result.pattern?.finalStatus).toBe('rule-satisfied');
    expect(result.pattern?.primary).toBe('正印格');
    expect(result.conclusion.summary).toContain('最终喜用神/用神未确定');
    expect(result.evidence.length).toBeGreaterThan(10);
  });

  it('keeps a neutral day master undetermined', () => {
    const result = chart('1986-05-29', '00:00').overallInterpretation;
    expect(result.strength?.summary).toContain('中和');
    expect(result.favorable?.finalStatus).toBe('insufficient');
    expect(result.favorable?.candidates).toEqual([]);
    expect(result.favorable?.useGod).toBeNull();
    expect(result.favorable?.joyGod).toBeNull();
    expect(result.pattern?.finalStatus).toBe('rule-satisfied');
    expect(result.conclusion.uncertainties.join(' ')).toContain('不能当作最终喜用神');
    expect(result.conclusion.summary).not.toContain('喜用神为');
  });

  it('does not give a unique pattern when pattern analysis is disputed', () => {
    const result = chart('2024-02-04', '17:00').overallInterpretation;
    expect(result.pattern?.finalStatus).toBe('disputed');
    expect(result.pattern?.primary).toBeNull();
    expect(result.conclusion.uncertainties.join(' ')).toContain('没有唯一确定格局');
    expect(result.pattern?.candidates.length).toBeGreaterThan(1);
  });

  it('does not invent a pattern when none is identified', () => {
    const result = chart('2023-01-04').overallInterpretation;
    expect(result.pattern?.finalStatus).toBe('not-identified');
    expect(result.pattern?.primary).toBeNull();
    expect(result.pattern?.candidates).toEqual([]);
    expect(result.conclusion.summary).toContain('格局：未识别到受支持的格局');
  });

  it('degrades cleanly when intermediate fields are missing', () => {
    const full = chart('2024-11-07');
    const partial = { ...full } as Record<string, unknown>;
    delete partial.favorableElements;
    delete partial.patternAnalysis;
    const result = analyzeOverallInterpretation(partial as never);
    expect(result.status).toBe('insufficient');
    expect(result.generatedFrom.favorableElements).toBe(false);
    expect(result.generatedFrom.patternAnalysis).toBe(false);
    expect(result.favorable).toBeNull();
    expect(result.pattern).toBeNull();
    expect(result.evidence.some((item) => item.source === 'overall.missing')).toBe(true);
    expect(result.conclusion.uncertainties.join(' ')).toContain('不补算');
  });

  it('preserves uncertainty for unknown birth time', () => {
    const result = createBaziChart(
      { date: '1990-05-01', timeKnown: false, gender: 'male' },
      { now },
    ).overallInterpretation;
    expect(result.status).toBe('partial');
    expect(result.overview.timeKnown).toBe(false);
    expect(result.overview.pillars).toHaveLength(3);
    expect(result.confidence).toBe('low');
    expect(result.conclusion.uncertainties.join(' ')).toContain('出生时间未知');
    expect(result.evidence.some((item) => item.source === 'chart.input.timeKnown')).toBe(true);
  });

  it('keeps evidence references consistent and unique', () => {
    const result = chart('2024-11-07').overallInterpretation;
    const ids = result.evidence.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    const knownIds = new Set(ids);
    for (const section of [result.strength, result.favorable, result.pattern]) {
      for (const id of section?.evidenceIds ?? []) expect(knownIds.has(id)).toBe(true);
    }
    expect(result.evidence.every((item) => item.source.length > 0)).toBe(true);
  });

  it('is deterministic and does not mutate source analyses', () => {
    const input = chart('2024-11-07');
    const before = JSON.stringify({
      strength: input.dayMasterStrength,
      favorable: input.favorableElements,
      pattern: input.patternAnalysis,
    });
    const first = input.overallInterpretation;
    const second = analyzeOverallInterpretation(input);
    expect(second).toEqual(first);
    const after = JSON.stringify({
      strength: input.dayMasterStrength,
      favorable: input.favorableElements,
      pattern: input.patternAnalysis,
    });
    expect(after).toBe(before);
  });

  it('does not introduce final useGod/joyGod or fate labels', () => {
    const result = chart('2024-11-07').overallInterpretation;
    expect(result.favorable?.useGod).toBeNull();
    expect(result.favorable?.joyGod).toBeNull();
    expect(result.conclusion.cannotJudge.join(' ')).toContain('吉凶');
    expect(result.conclusion.summary).not.toMatch(/好命|坏命|必然富贵|必然贫贱/);
  });
});
