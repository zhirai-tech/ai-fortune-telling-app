import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import { analyzePatterns } from '../../modules/bazi/pattern-analysis.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart(date: string, time = '12:00') {
  return createBaziChart({ date, time, timeKnown: true, gender: 'male' }, { now });
}

describe('pattern candidate analysis', () => {
  it('recognizes a single transparent month hidden-stem candidate', () => {
    const result = chart('1986-05-29', '00:00').patternAnalysis;
    expect(result.monthCommand).toMatchObject({ branch: '巳', monthName: '巳月' });
    expect(result.monthHiddenStems.map((item) => [item.gan, item.role, item.transparent])).toEqual([
      ['丙', 'main', true],
      ['戊', 'middle', false],
      ['庚', 'residual', false],
    ]);
    expect(result.candidates.map((item) => item.name)).toEqual(['正财格', '正官格', '正印格']);
    expect(result.candidates[0]).toMatchObject({
      name: '正财格',
      tenGod: '正财',
      sourceGan: '丙',
      sourceRole: 'main',
      transparent: true,
      status: 'satisfied',
    });
    expect(result.final).toMatchObject({
      status: 'rule-satisfied',
      primary: '正财格',
    });
  });

  it('keeps multiple transparent candidates and refuses a unique pattern', () => {
    const result = chart('2024-02-04', '17:00').patternAnalysis;
    expect(result.candidates.map((item) => item.name)).toEqual(['七杀格', '偏印格']);
    expect(result.candidates.every((item) => item.status === 'satisfied')).toBe(true);
    expect(result.unsupported[0]).toMatchObject({ gan: '戊', tenGod: '比肩' });
    expect(result.final.status).toBe('disputed');
    expect(result.final.primary).toBeNull();
  });

  it('does not confirm candidates whose hidden stem is not transparent', () => {
    const result = chart('1990-05-01', '08:00').patternAnalysis;
    expect(result.candidates.length).toBeGreaterThan(0);
    expect(result.candidates.every((item) => item.status === 'unconfirmed')).toBe(true);
    expect(result.candidates.every((item) => item.transparent === false)).toBe(true);
    expect(result.final.status).toBe('insufficient');
    expect(result.final.primary).toBeNull();
    expect(result.final.summary).toContain('未透干');
  });

  it('reports unsupported month hidden ten gods instead of forcing a pattern', () => {
    const result = chart('2023-01-04').patternAnalysis;
    expect(result.unsupported).toHaveLength(1);
    expect(result.unsupported[0]).toMatchObject({ tenGod: '劫财' });
    expect(result.candidates).toHaveLength(0);
    expect(result.final.status).toBe('not-identified');
    expect(result.final.primary).toBeNull();
  });

  it('marks a non-main transparent stem as disputed when the main qi is hidden', () => {
    const result = chart('2023-01-06').patternAnalysis;
    const main = result.monthHiddenStems.find((item) => item.role === 'main');
    expect(main?.transparent).toBe(false);
    expect(result.candidates.some((item) => item.status === 'satisfied')).toBe(true);
    expect(result.final.status).toBe('disputed');
    expect(result.candidates.some((item) => item.conflicts.length > 0)).toBe(true);
    expect(result.final.primary).toBeNull();
  });

  it('does not invent an hour pillar for unknown time', () => {
    const result = createBaziChart(
      { date: '1990-05-01', timeKnown: false, gender: 'male' },
      { now },
    ).patternAnalysis;
    expect(result.missingInfo.join(' ')).toContain('出生时间未知');
    expect(result.confidence).toBe('low');
    expect(result.monthHiddenStems.length).toBeGreaterThan(0);
    expect(result.final.primary).toBeNull();
  });

  it('uses the existing ten-god mapping and existing month hidden details', () => {
    const input = chart('1986-05-29', '00:00');
    const result = analyzePatterns(input);
    for (const hidden of input.pillars.month.hiddenStemDetails) {
      const item = result.monthHiddenStems.find((entry) => entry.gan === hidden.gan);
      expect(item?.tenGod).toBe(hidden.tenGod);
    }
    for (const candidate of result.candidates) {
      expect(candidate.tenGod).toBe(
        result.monthHiddenStems.find((entry) => entry.gan === candidate.sourceGan)?.tenGod,
      );
    }
  });

  it('does not modify stage 22/24 results', () => {
    const input = chart('2024-02-04', '17:00');
    const result = input.patternAnalysis;
    expect(input.dayMasterStrength.result).toBe('偏弱');
    expect(input.favorableElements.final.useGod).toBeNull();
    expect(input.favorableElements.final.joyGod).toBeNull();
    expect(result.dayMaster.gan).toBe(input.dayMaster.gan);
    expect(result.final.status).toBe('disputed');
  });

  it('is deterministic for the same four pillars', () => {
    const first = chart('2024-02-04', '17:00').patternAnalysis;
    const second = chart('2024-02-04', '17:00').patternAnalysis;
    expect(second).toEqual(first);
  });
});
