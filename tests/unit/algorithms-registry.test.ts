import { describe, expect, it } from 'vitest';
import {
  ALGORITHMS,
  availableAlgorithms,
  getAlgorithm,
} from '../../modules/algorithms/registry.js';

describe('algorithm registry', () => {
  it('has unique, fully described entries', () => {
    const ids = ALGORITHMS.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of ALGORITHMS) {
      expect(item.name.length).toBeGreaterThan(0);
      expect(item.icon.length).toBeGreaterThan(0);
      expect(item.description.length).toBeGreaterThan(0);
      expect(item.contexts.length).toBeGreaterThan(0);
      expect(item.limitations.length).toBeGreaterThan(0);
    }
  });

  it('only marks an algorithm available when it has a real execution path', () => {
    for (const item of ALGORITHMS) {
      if (item.available) {
        expect(item.capability).toBe('real_engine');
        expect(item.executionPath).toBeTruthy();
      } else {
        expect(item.capability).toBe('unavailable');
        expect(item.executionPath).toBeNull();
      }
    }
    expect(availableAlgorithms().map((item) => item.id)).toEqual(['iching', 'tarot', 'bazi']);
  });

  it('keeps the real I Ching engine and excludes unavailable algorithms', () => {
    expect(getAlgorithm('iching')?.capability).toBe('real_engine');
    expect(getAlgorithm('tarot')?.available).toBe(true);
    expect(getAlgorithm('tarot')?.capability).toBe('real_engine');
    expect(getAlgorithm('tarot')?.executionPath).toBe('/pages/tarot.html');
    expect(getAlgorithm('astrology')?.limitations.join('')).toContain('尚未实现');
    expect(getAlgorithm('missing')).toBeNull();
  });
});
