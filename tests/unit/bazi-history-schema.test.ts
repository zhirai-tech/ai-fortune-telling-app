import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';
import {
  CURRENT_BAZI_SCHEMA_VERSION,
  inspectBaziHistorySchema,
} from '../../modules/bazi/history-schema.js';
import { checkBaziConsistency } from '../../modules/bazi/consistency-check.js';

const now = new Date('2026-10-27T12:00:00Z');

function chart() {
  return createBaziChart(
    { date: '2024-11-07', time: '12:00', timeKnown: true, gender: 'male' },
    { now },
  );
}

describe('bazi history schema', () => {
  it('marks a freshly generated chart as current', () => {
    const result = inspectBaziHistorySchema(chart());
    expect(result.classification).toBe('current');
    expect(result.declaredVersion).toBe(CURRENT_BAZI_SCHEMA_VERSION);
    expect(result.currentVersion).toBe(1);
    expect(result.safeToRead).toBe(true);
    expect(result.issues).toHaveLength(0);
  });

  it('classifies unversioned full records as legacy-compatible without inventing a version', () => {
    const record = { ...chart() } as Record<string, unknown>;
    delete record.schemaVersion;
    const result = inspectBaziHistorySchema(record);
    expect(result.classification).toBe('legacy-compatible');
    expect(result.declaredVersion).toBeNull();
    expect(result.safeToRead).toBe(true);
    expect(result.missingFields).toHaveLength(0);
  });

  it('classifies unversioned records missing later fields as legacy-partial', () => {
    const record = { ...chart() } as Record<string, unknown>;
    delete record.schemaVersion;
    for (const key of [
      'wuXingWithHiddenStems',
      'seasonalStrength',
      'dayMasterStrength',
      'favorableElements',
      'patternAnalysis',
      'overallInterpretation',
    ]) {
      delete record[key];
    }
    const result = inspectBaziHistorySchema(record);
    expect(result.classification).toBe('legacy-partial');
    expect(result.declaredVersion).toBeNull();
    expect(result.safeToRead).toBe(true);
    expect(result.issues.every((item) => item.severity !== 'error')).toBe(true);
    expect(result.missingFields.length).toBeGreaterThan(0);
  });

  it('classifies unversioned records missing core fields as legacy-incomplete', () => {
    const record = { ...chart() } as Record<string, unknown>;
    delete record.schemaVersion;
    delete record.dayMaster;
    const result = inspectBaziHistorySchema(record);
    expect(result.classification).toBe('legacy-incomplete');
    expect(result.safeToRead).toBe(false);
    expect(result.issues.some((item) => item.id === 'SCHEMA_CORE_FIELD_MISSING')).toBe(true);
  });

  it('classifies malformed core structures without auto-fixing them', () => {
    const record = { ...chart() } as Record<string, unknown>;
    record.dayMaster = 'not-an-object';
    const result = inspectBaziHistorySchema(record);
    expect(result.classification).toBe('malformed');
    expect(result.safeToRead).toBe(false);
    expect(result.typeErrors).toContain('dayMaster');
  });

  it('refuses a future schema version instead of reading it as current', () => {
    const record = { ...chart(), schemaVersion: 2 } as Record<string, unknown>;
    const result = inspectBaziHistorySchema(record);
    expect(result.classification).toBe('unsupported-version');
    expect(result.declaredVersion).toBe(2);
    expect(result.safeToRead).toBe(false);
    expect(result.issues.some((item) => item.id === 'SCHEMA_VERSION_UNSUPPORTED')).toBe(true);
  });

  it('keeps schema and content consistency diagnoses separate', () => {
    const record = { ...chart() } as Record<string, unknown>;
    delete record.schemaVersion;
    delete record.favorableElements;
    delete record.patternAnalysis;
    const schema = inspectBaziHistorySchema(record);
    const consistency = checkBaziConsistency(record as never);
    expect(schema.classification).toBe('legacy-partial');
    expect(schema.safeToRead).toBe(true);
    expect(consistency.status).toBe('insufficient');
    expect(consistency.issues.some((item) => item.id === 'FAVORABLE_MISSING')).toBe(true);
  });

  it('is deterministic and read-only', () => {
    const input = chart();
    const before = JSON.stringify(input);
    const first = inspectBaziHistorySchema(input);
    const second = inspectBaziHistorySchema(input);
    expect(second).toEqual(first);
    expect(JSON.stringify(input)).toBe(before);
  });

  it('preserves issue lists when multiple problems exist', () => {
    const record = { ...chart(), schemaVersion: 2 } as Record<string, unknown>;
    delete record.dayMaster;
    const result = inspectBaziHistorySchema(record);
    expect(result.classification).toBe('unsupported-version');
    expect(result.issues.length).toBeGreaterThan(1);
  });
});
