import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import { checkBaziConsistency } from '../../modules/bazi/consistency-check.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart(date = '2024-11-07', time = '12:00') {
  return createBaziChart({ date, time, timeKnown: true, gender: 'male' }, { now });
}

function codes(result: ReturnType<typeof checkBaziConsistency>): string[] {
  return result.issues.map((item) => item.id);
}

describe('bazi consistency checker', () => {
  it('passes a complete, internally consistent chart', () => {
    const result = checkBaziConsistency(chart());
    expect(result.status).toBe('ok');
    expect(result.issues).toHaveLength(0);
    expect(result.checkedSources).toContain('chart.dayMasterStrength');
    expect(result.checkedSources).toContain('chart.overallInterpretation');
  });

  it('accepts unknown time as a warning, not an algorithm error', () => {
    const unknown = createBaziChart(
      { date: '1990-05-01', timeKnown: false, gender: 'male' },
      { now },
    );
    const result = checkBaziConsistency(unknown);
    expect(result.status).toBe('warnings');
    expect(result.issues.some((item) => item.id === 'UNKNOWN_TIME_ACCEPTED')).toBe(true);
    expect(result.issues.every((item) => item.severity !== 'error')).toBe(true);
  });

  it('treats old records with missing new fields as insufficient, not corrupt', () => {
    const full = chart('1986-05-29', '00:00') as unknown as Record<string, unknown>;
    const old = structuredClone(full) as Record<string, unknown>;
    const pillars = old.pillars as Record<string, Record<string, unknown>>;
    for (const key of ['year', 'month', 'day', 'hour']) {
      if (pillars[key]) delete pillars[key].hiddenStemDetails;
    }
    for (const key of [
      'wuXingWithHiddenStems',
      'seasonalStrength',
      'dayMasterStrength',
      'favorableElements',
      'patternAnalysis',
      'overallInterpretation',
    ]) {
      delete old[key];
    }
    const result = checkBaziConsistency(old as never);
    expect(result.status).toBe('insufficient');
    expect(result.issues.every((item) => item.severity !== 'error')).toBe(true);
    expect(result.issues.some((item) => item.id === 'HIDDEN_DETAILS_MISSING')).toBe(true);
    expect(result.issues.some((item) => item.id === 'FAVORABLE_MISSING')).toBe(true);
  });

  it('detects missing favorable/pattern analysis', () => {
    const base = structuredClone(chart()) as unknown as Record<string, unknown>;
    delete base.favorableElements;
    delete base.patternAnalysis;
    const result = checkBaziConsistency(base as never);
    expect(result.status).toBe('insufficient');
    expect(codes(result)).toContain('FAVORABLE_MISSING');
    expect(codes(result)).toContain('PATTERN_MISSING');
  });

  it('detects strength score, threshold and confidence inconsistencies', () => {
    const base = chart();
    const badScore = structuredClone(base) as unknown as {
      dayMasterStrength: { scores: { total: number } };
    };
    badScore.dayMasterStrength.scores.total = 99;
    expect(codes(checkBaziConsistency(badScore as never))).toContain('STRENGTH_TOTAL_COMPONENTS');

    const badThreshold = structuredClone(base) as unknown as {
      dayMasterStrength: { result: string };
    };
    badThreshold.dayMasterStrength.result = '偏弱';
    expect(codes(checkBaziConsistency(badThreshold as never))).toContain(
      'STRENGTH_RESULT_THRESHOLD',
    );

    const unknown = createBaziChart(
      { date: '1990-05-01', timeKnown: false, gender: 'male' },
      { now },
    );
    const badConfidence = structuredClone(unknown) as unknown as {
      dayMasterStrength: { confidence: string };
    };
    badConfidence.dayMasterStrength.confidence = 'high';
    expect(codes(checkBaziConsistency(badConfidence as never))).toContain(
      'STRENGTH_CONFIDENCE_MISMATCH',
    );
  });

  it('detects overall day-master and evidence inconsistencies', () => {
    const bad = structuredClone(chart()) as unknown as {
      overallInterpretation: {
        overview: { dayMaster: { gan: string } };
        evidence: { source: string }[];
      };
    };
    bad.overallInterpretation.overview.dayMaster.gan = '甲';
    expect(codes(checkBaziConsistency(bad as never))).toContain('OVERALL_DAY_MASTER_MISMATCH');

    const badEvidence = structuredClone(chart()) as unknown as {
      overallInterpretation: { evidence: { source: string }[] };
    };
    badEvidence.overallInterpretation.evidence[0]!.source = 'unknown.path';
    expect(codes(checkBaziConsistency(badEvidence as never))).toContain(
      'OVERALL_EVIDENCE_SOURCE_UNKNOWN',
    );
  });

  it('detects pattern status/primary conflicts', () => {
    const bad = structuredClone(chart()) as unknown as {
      patternAnalysis: { final: { status: string; primary: string | null } };
    };
    bad.patternAnalysis.final.status = 'disputed';
    expect(codes(checkBaziConsistency(bad as never))).toContain('PATTERN_DISPUTED_HAS_PRIMARY');

    const bad2 = structuredClone(chart()) as unknown as {
      patternAnalysis: { final: { status: string; primary: string | null } };
    };
    bad2.patternAnalysis.final.status = 'not-identified';
    expect(codes(checkBaziConsistency(bad2 as never))).toContain(
      'PATTERN_NOT_IDENTIFIED_HAS_PRIMARY',
    );
  });

  it('detects statuses that contradict their candidate lists', () => {
    const badPattern = structuredClone(chart('1986-05-29', '00:00')) as unknown as {
      patternAnalysis: { final: { status: string } };
    };
    badPattern.patternAnalysis.final.status = 'insufficient';
    expect(codes(checkBaziConsistency(badPattern as never))).toContain(
      'PATTERN_INSUFFICIENT_HAS_SATISFIED',
    );

    const badNotIdentified = structuredClone(chart('1986-05-29', '00:00')) as unknown as {
      patternAnalysis: { final: { status: string } };
    };
    badNotIdentified.patternAnalysis.final.status = 'not-identified';
    expect(codes(checkBaziConsistency(badNotIdentified as never))).toContain(
      'PATTERN_NOT_IDENTIFIED_HAS_CANDIDATES',
    );

    const badFavorable = structuredClone(chart('2024-02-04', '17:00')) as unknown as {
      favorableElements: { final: { status: string } };
    };
    badFavorable.favorableElements.final.status = 'insufficient';
    expect(codes(checkBaziConsistency(badFavorable as never))).toContain(
      'INSUFFICIENT_HAS_FAVORABLE',
    );
  });

  it('detects useGod/joyGod being presented as determined', () => {
    const bad = structuredClone(chart()) as unknown as {
      favorableElements: { final: { useGod: string | null } };
    };
    bad.favorableElements.final.useGod = '火';
    expect(codes(checkBaziConsistency(bad as never))).toContain('HIDDEN_FAVORABLE_FINALIZED');
  });

  it('detects mixed wuxing scopes', () => {
    const bad = structuredClone(chart()) as unknown as {
      wuXingWithHiddenStems: { counts: Record<string, number>; total: number };
    };
    bad.wuXingWithHiddenStems.counts = { 木: 2, 火: 2, 土: 1, 金: 1, 水: 2 };
    bad.wuXingWithHiddenStems.total = 8;
    expect(codes(checkBaziConsistency(bad as never))).toContain('HIDDEN_STATS_COUNT_MISMATCH');
  });

  it('is deterministic and read-only', () => {
    const base = chart();
    const before = JSON.stringify(base);
    const first = checkBaziConsistency(base);
    const second = checkBaziConsistency(base);
    expect(second).toEqual(first);
    expect(JSON.stringify(base)).toBe(before);
  });
});
