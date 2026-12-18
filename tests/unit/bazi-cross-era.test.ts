import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';

const fixture = JSON.parse(
  readFileSync(new URL('../fixtures/bazi-cross-era-1900-2100.json', import.meta.url), 'utf8'),
) as {
  random: {
    input: CaseInput;
    expected: { year: string; month: string; day: string; hour: string };
  }[];
  jieBoundaries: { input: CaseInput; expected: { month: string }; jie: string }[];
  lichun: { input: CaseInput; expected: { year: string; month: string } }[];
  dayBoundary: { input: CaseInput; expected: { day: string } }[];
  special: {
    input: CaseInput;
    expected: { year: string; month: string; day: string; hour: string };
  }[];
};

const now = new Date('2026-10-27T12:00:00Z');

type CaseInput = { date: string; time: string; timeKnown?: boolean };

function chart(input: CaseInput) {
  return createBaziChart(
    {
      date: input.date,
      time: input.time.slice(0, 5),
      timeKnown: input.timeKnown ?? true,
      gender: 'male',
    },
    { now },
  );
}

describe('bazi cross-era regression 1900-2100', () => {
  it('matches sxtwl on stratified normal four-pillar samples (84)', () => {
    for (const item of fixture.random) {
      const c = chart(item.input as CaseInput);
      expect(c.pillars.year.ganZhi, JSON.stringify(item)).toBe(item.expected.year);
      expect(c.pillars.month.ganZhi, JSON.stringify(item)).toBe(item.expected.month);
      expect(c.pillars.day.ganZhi, JSON.stringify(item)).toBe(item.expected.day);
      expect(c.pillars.hour?.ganZhi, JSON.stringify(item)).toBe(item.expected.hour);
    }
  }, 30000);

  it('switches month branches across all 12 Jie boundaries in sampled decades (504)', () => {
    for (const item of fixture.jieBoundaries) {
      const c = chart(item.input as CaseInput);
      expect(c.pillars.month.zhi, `${item.input.date} ${item.input.time} ${item.jie}`).toBe(
        item.expected.month,
      );
    }
  }, 30000);

  it('switches year and month at Li Chun in sampled decades (42)', () => {
    for (const item of fixture.lichun) {
      const c = chart(item.input as CaseInput);
      expect(c.pillars.year.ganZhi, `${item.input.date} ${item.input.time}`).toBe(
        item.expected.year,
      );
      expect(c.pillars.month.zhi, `${item.input.date} ${item.input.time}`).toBe(
        item.expected.month,
      );
    }
  });

  it('changes day pillar at the project 23:00 boundary in sampled decades (42)', () => {
    for (const item of fixture.dayBoundary) {
      const c = chart(item.input as CaseInput);
      expect(c.pillars.day.ganZhi, `${item.input.date} ${item.input.time}`).toBe(item.expected.day);
    }
  });

  it('matches sxtwl for leap, century and cross-month/day cases (8)', () => {
    for (const item of fixture.special) {
      const c = chart(item.input as CaseInput);
      expect(c.pillars.year.ganZhi, JSON.stringify(item)).toBe(item.expected.year);
      expect(c.pillars.month.ganZhi, JSON.stringify(item)).toBe(item.expected.month);
      expect(c.pillars.day.ganZhi, JSON.stringify(item)).toBe(item.expected.day);
      expect(c.pillars.hour?.ganZhi, JSON.stringify(item)).toBe(item.expected.hour);
    }
  });
});
