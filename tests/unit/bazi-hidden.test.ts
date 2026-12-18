import { describe, expect, it } from 'vitest';
import {
  HIDDEN_STEMS,
  GAN_ELEMENT,
  GAN_YIN_YANG,
  buildHiddenStemDetails,
} from '../../modules/bazi/hidden-stems.js';
import { createBaziChart } from '../../modules/bazi/engine.js';

describe('hidden stem table', () => {
  it('defines all twelve branches with main/middle/residual order', () => {
    expect(Object.keys(HIDDEN_STEMS)).toHaveLength(12);
    const expected = {
      子: ['癸'],
      丑: ['己', '癸', '辛'],
      寅: ['甲', '丙', '戊'],
      卯: ['乙'],
      辰: ['戊', '乙', '癸'],
      巳: ['丙', '戊', '庚'],
      午: ['丁', '己'],
      未: ['己', '丁', '乙'],
      申: ['庚', '壬', '戊'],
      酉: ['辛'],
      戌: ['戊', '辛', '丁'],
      亥: ['壬', '甲'],
    } as const;
    for (const [branch, stems] of Object.entries(expected)) {
      expect(HIDDEN_STEMS[branch]?.map((item) => item.gan)).toEqual(stems);
    }
    expect(HIDDEN_STEMS['子']?.map((item) => item.role)).toEqual(['main']);
    expect(HIDDEN_STEMS['丑']?.map((item) => item.role)).toEqual(['main', 'middle', 'residual']);
    expect(HIDDEN_STEMS['午']?.map((item) => item.role)).toEqual(['main', 'middle']);
  });

  it('maps stems to elements and yin/yang without AI', () => {
    expect(GAN_ELEMENT['甲']).toBe('木');
    expect(GAN_ELEMENT['丙']).toBe('火');
    expect(GAN_ELEMENT['戊']).toBe('土');
    expect(GAN_ELEMENT['庚']).toBe('金');
    expect(GAN_ELEMENT['癸']).toBe('水');
    expect(GAN_YIN_YANG['甲']).toBe('阳');
    expect(GAN_YIN_YANG['乙']).toBe('阴');
    expect(GAN_YIN_YANG['壬']).toBe('阳');
    expect(GAN_YIN_YANG['癸']).toBe('阴');
  });

  it('builds details with ten-god mapping and does not invent missing ten gods', () => {
    const details = buildHiddenStemDetails(
      '巳',
      new Map([
        ['丙', '正财'],
        ['戊', '正官'],
        ['庚', '正印'],
      ]),
    );
    expect(details.map((item) => [item.gan, item.role, item.element, item.tenGod])).toEqual([
      ['丙', 'main', '火', '正财'],
      ['戊', 'middle', '土', '正官'],
      ['庚', 'residual', '金', '正印'],
    ]);
    expect(buildHiddenStemDetails('子')[0]?.tenGod).toBeNull();
  });
});

describe('bazi hidden stems and composition', () => {
  const now = new Date('2026-10-27T12:00:00Z');
  const chart = createBaziChart(
    { date: '1986-05-29', time: '00:00', timeKnown: true, gender: 'male' },
    { now },
  );

  it('attaches hidden details to each pillar', () => {
    expect(chart.pillars.year.hiddenStemDetails.map((item) => item.gan)).toEqual([
      '甲',
      '丙',
      '戊',
    ]);
    expect(chart.pillars.month.hiddenStemDetails.map((item) => item.gan)).toEqual([
      '丙',
      '戊',
      '庚',
    ]);
    expect(chart.pillars.day.hiddenStemDetails.map((item) => item.gan)).toEqual(['辛']);
    expect(chart.pillars.hour?.hiddenStemDetails.map((item) => item.gan)).toEqual(['癸']);
    expect(chart.pillars.month.hiddenStemDetails.map((item) => item.tenGod)).toEqual([
      '正财',
      '正官',
      '正印',
    ]);
  });

  it('keeps the original wuxing count and adds a separate hidden-inclusive count', () => {
    expect(chart.wuXing).toEqual({ 木: 1, 火: 2, 土: 0, 金: 1, 水: 4 });
    expect(chart.wuXingStats.total).toBe(8);
    expect(chart.wuXingWithHiddenStems.counts).toEqual({
      木: 1,
      火: 3,
      土: 2,
      金: 2,
      水: 4,
    });
    expect(chart.wuXingWithHiddenStems.total).toBe(12);
    const percentSum = Object.values(chart.wuXingWithHiddenStems.percent).reduce(
      (sum, value) => sum + value,
      0,
    );
    expect(percentSum).toBeCloseTo(100, 1);
    expect(chart.wuXingWithHiddenStems.scope).toContain('不重复计地支主气');
  });

  it('counts six characters plus hidden stems when time is unknown', () => {
    const unknown = createBaziChart(
      { date: '1990-05-01', timeKnown: false, gender: 'male' },
      { now },
    );
    expect(unknown.pillars.hour).toBeNull();
    expect(unknown.wuXingWithHiddenStems.total).toBe(11);
    expect(unknown.wuXingWithHiddenStems.counts).toEqual({
      木: 2,
      火: 3,
      土: 3,
      金: 2,
      水: 1,
    });
  });

  it('changes hidden-stem ten gods when the day stem changes', () => {
    const first = createBaziChart(
      { date: '2024-02-04', time: '17:00', timeKnown: true, gender: 'male' },
      { now },
    );
    const second = createBaziChart(
      { date: '2024-02-05', time: '12:00', timeKnown: true, gender: 'male' },
      { now },
    );
    expect(first.pillars.year.ganZhi).toBe('甲辰');
    expect(second.pillars.year.ganZhi).toBe('甲辰');
    expect(first.pillars.year.hiddenStemDetails.map((item) => item.tenGod)).not.toEqual(
      second.pillars.year.hiddenStemDetails.map((item) => item.tenGod),
    );
  });
});
