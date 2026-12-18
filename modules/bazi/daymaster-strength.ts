import type { BaziChart, BaziPillar, BaziPillarKey } from './types.js';
import { GAN_ELEMENT, GAN_YIN_YANG } from './hidden-stems.js';
import type { HiddenStemDetail, HiddenStemRole } from './hidden-stems.js';
import type { WuXingSeasonState } from './seasonal-strength.js';

export type DayMasterStrengthResult = '偏强' | '中和' | '偏弱' | '暂无法可靠判定';
export type DayMasterConfidence = 'high' | 'medium' | 'low';
export type DayMasterFactorEffect = 'support' | 'restrain' | 'neutral';

export interface DayMasterFactor {
  readonly source: 'month-command' | 'visible-stem' | 'hidden-stem';
  readonly pillar: BaziPillarKey | null;
  readonly label: string;
  readonly element: string;
  readonly relation: '比劫' | '印星' | '食伤' | '财星' | '官杀' | '月令';
  readonly effect: DayMasterFactorEffect;
  readonly weight: number;
  readonly contribution: number;
  readonly basis: string;
}

export interface DayMasterRoot {
  readonly pillar: BaziPillarKey;
  readonly pillarLabel: string;
  readonly branch: string;
  readonly gan: string;
  readonly role: HiddenStemRole;
  readonly weight: number;
}

export interface BaziDayMasterStrength {
  readonly dayMaster: {
    readonly gan: string;
    readonly element: string;
    readonly yinYang: string;
  };
  readonly monthCommand: {
    readonly branch: string;
    readonly ganZhi: string;
    readonly monthName: string;
    readonly season: string;
    readonly seasonState: WuXingSeasonState;
    readonly seasonScore: number;
  };
  readonly factors: readonly DayMasterFactor[];
  readonly supportingFactors: readonly DayMasterFactor[];
  readonly restrainingFactors: readonly DayMasterFactor[];
  readonly rootAnalysis: {
    readonly hasRoot: boolean;
    readonly rootCount: number;
    readonly rootWeight: number;
    readonly roots: readonly DayMasterRoot[];
    readonly note: string;
  };
  readonly scores: {
    readonly season: number;
    readonly visibleStems: number;
    readonly hiddenStems: number;
    readonly support: number;
    readonly restrain: number;
    readonly total: number;
  };
  readonly result: DayMasterStrengthResult;
  readonly confidence: DayMasterConfidence;
  readonly methodology: string;
  readonly limitations: readonly string[];
  readonly note: string;
}

const ELEMENT_GENERATES: Readonly<Record<string, string>> = {
  木: '火',
  火: '土',
  土: '金',
  金: '水',
  水: '木',
};

const ELEMENT_CONTROLS: Readonly<Record<string, string>> = {
  木: '土',
  土: '水',
  水: '火',
  火: '金',
  金: '木',
};

export const ROLE_WEIGHT: Readonly<Record<HiddenStemRole, number>> = {
  main: 0.6,
  middle: 0.3,
  residual: 0.2,
};

export const SEASON_SCORE: Readonly<Record<WuXingSeasonState, number>> = {
  旺: 3,
  相: 2,
  休: 0,
  囚: -2,
  死: -3,
};

const PILLAR_LABEL: Readonly<Record<BaziPillarKey, string>> = {
  year: '年柱',
  month: '月柱',
  day: '日柱',
  hour: '时柱',
};

const SUPPORT_RELATIONS = new Set(['比劫', '印星']);
const RESTRAIN_RELATIONS = new Set(['食伤', '财星', '官杀']);

function relationFor(dayElement: string, otherElement: string): DayMasterFactor['relation'] {
  if (dayElement === otherElement) return '比劫';
  if (ELEMENT_GENERATES[dayElement] === otherElement) return '食伤';
  if (ELEMENT_GENERATES[otherElement] === dayElement) return '印星';
  if (ELEMENT_CONTROLS[dayElement] === otherElement) return '财星';
  return '官杀';
}

function relationBasis(
  relation: DayMasterFactor['relation'],
  dayElement: string,
  otherElement: string,
): string {
  switch (relation) {
    case '比劫':
      return `${otherElement}与日主${dayElement}同五行，为比劫，生扶`;
    case '印星':
      return `${otherElement}生日主${dayElement}，为印星，生扶`;
    case '食伤':
      return `日主${dayElement}生${otherElement}，为食伤，泄耗`;
    case '财星':
      return `日主${dayElement}克${otherElement}，为财星，耗身`;
    case '官杀':
      return `${otherElement}克日主${dayElement}，为官杀，制约`;
    default:
      return '';
  }
}

function effectFor(relation: DayMasterFactor['relation']): DayMasterFactorEffect {
  if (SUPPORT_RELATIONS.has(relation)) return 'support';
  if (RESTRAIN_RELATIONS.has(relation)) return 'restrain';
  return 'neutral';
}

function factorContribution(effect: DayMasterFactorEffect, weight: number): number {
  if (effect === 'support') return weight;
  if (effect === 'restrain') return -weight;
  return 0;
}

export function strengthResultFor(total: number): DayMasterStrengthResult {
  if (total >= 2) return '偏强';
  if (total <= -2) return '偏弱';
  return '中和';
}

export function strengthConfidenceFor(total: number, hourMissing: boolean): DayMasterConfidence {
  if (hourMissing || Math.abs(total) < 2) return 'low';
  return Math.abs(total) >= 3 ? 'high' : 'medium';
}

function hiddenFactor(
  pillar: BaziPillar,
  detail: HiddenStemDetail,
  dayElement: string,
): DayMasterFactor {
  const relation = relationFor(dayElement, detail.element);
  const weight = ROLE_WEIGHT[detail.role];
  const effect = effectFor(relation);
  return {
    source: 'hidden-stem',
    pillar: pillar.key,
    label: `${PILLAR_LABEL[pillar.key]}${pillar.zhi}藏${detail.gan}`,
    element: detail.element,
    relation,
    effect,
    weight,
    contribution: factorContribution(effect, weight),
    basis: `${relationBasis(relation, dayElement, detail.element)}；${detail.role === 'main' ? '主气' : detail.role === 'middle' ? '中气' : '余气'}权重 ${weight}，非天干透出。`,
  };
}

/**
 * A transparent, project-defined rule model. It is intentionally not a
 * statistically calibrated probability and does not claim to be a canonical
 * school of bazi strength calculation.
 */
export function analyzeDayMasterStrength(chart: BaziChart): BaziDayMasterStrength {
  const dayGan = chart.dayMaster.gan;
  const dayElement = chart.dayMaster.element;
  const month = chart.pillars.month;
  const seasonal = chart.seasonalStrength;
  const dayState = seasonal.states.find((item) => item.element === dayElement)?.state ?? '休';
  const seasonScore = SEASON_SCORE[dayState];
  const factors: DayMasterFactor[] = [];

  factors.push({
    source: 'month-command',
    pillar: 'month',
    label: `${seasonal.monthName}${seasonal.monthGanZhi}`,
    element: seasonal.seasonElement,
    relation: '月令',
    effect: seasonScore > 0 ? 'support' : seasonScore < 0 ? 'restrain' : 'neutral',
    weight: Math.abs(seasonScore),
    contribution: seasonScore,
    basis: `${seasonal.basis} 日主${dayGan}${dayElement}在${seasonal.monthName}为${dayState}，季节分 ${seasonScore}。月令只是因素之一。`,
  });

  const visiblePillars: readonly BaziPillar[] = [
    chart.pillars.year,
    chart.pillars.month,
    chart.pillars.day,
    ...(chart.pillars.hour ? [chart.pillars.hour] : []),
  ];
  let visibleStems = 0;
  for (const pillar of visiblePillars) {
    if (pillar.key === 'day') continue;
    const element = GAN_ELEMENT[pillar.gan] ?? '';
    if (!element) continue;
    const relation = relationFor(dayElement, element);
    const effect = effectFor(relation);
    const weight = 1;
    const contribution = factorContribution(effect, weight);
    visibleStems += contribution;
    factors.push({
      source: 'visible-stem',
      pillar: pillar.key,
      label: `${PILLAR_LABEL[pillar.key]}天干${pillar.gan}`,
      element,
      relation,
      effect,
      weight,
      contribution,
      basis: `${relationBasis(relation, dayElement, element)}；天干透出，权重 1。`,
    });
  }

  let hiddenStems = 0;
  const roots: DayMasterRoot[] = [];
  for (const pillar of visiblePillars) {
    for (const detail of pillar.hiddenStemDetails) {
      const factor = hiddenFactor(pillar, detail, dayElement);
      hiddenStems += factor.contribution;
      factors.push(factor);
      if (detail.element === dayElement) {
        roots.push({
          pillar: pillar.key,
          pillarLabel: PILLAR_LABEL[pillar.key],
          branch: pillar.zhi,
          gan: detail.gan,
          role: detail.role,
          weight: ROLE_WEIGHT[detail.role],
        });
      }
    }
  }

  const supportingFactors = factors.filter((item) => item.effect === 'support');
  const restrainingFactors = factors.filter((item) => item.effect === 'restrain');
  const support = supportingFactors.reduce((sum, item) => sum + item.contribution, 0);
  const restrain = restrainingFactors.reduce((sum, item) => sum + Math.abs(item.contribution), 0);
  const total = Math.round((seasonScore + visibleStems + hiddenStems) * 10) / 10;
  const hourMissing = chart.pillars.hour === null;
  const result: DayMasterStrengthResult = total >= 2 ? '偏强' : total <= -2 ? '偏弱' : '中和';
  const confidence: DayMasterConfidence =
    hourMissing || Math.abs(total) < 2 ? 'low' : Math.abs(total) >= 3 ? 'high' : 'medium';

  const rootWeight = Math.round(roots.reduce((sum, item) => sum + item.weight, 0) * 10) / 10;
  const rootAnalysis = {
    hasRoot: roots.length > 0,
    rootCount: roots.length,
    rootWeight,
    roots,
    note:
      roots.length > 0
        ? `日主${dayElement}在已知地支中有 ${roots.length} 个同五行藏干根，按主/中/余气权重合计 ${rootWeight}；根气已计入藏干因素，不重复加分。`
        : `日主${dayElement}在已知地支中没有同五行藏干根。`,
  };

  const limitations: string[] = [
    '本结果是本系统固定规则模型的估计，不是统计校准概率，也不是唯一公认命理标准。',
    '确定性等级描述规则完整度和判断稳定性，不是概率。',
    '未计算地支合冲刑害、月令司令、调候、透干强弱、格局和喜用神。',
    '月令季节状态与其他因素分别计分，但月令不是唯一决定因素。',
    '不将五行出现次数、旺相休囚死单一状态直接当作最终强弱。',
  ];
  if (hourMissing) {
    limitations.push('出生时间未知：时柱天干、时支藏干和时支根气未纳入，结论稳定性降低。');
  }
  if (Math.abs(total) < 1) {
    limitations.push('支持与克泄耗接近，结果只能归入“中和”，不宜当作明确强弱结论。');
  }

  return {
    dayMaster: {
      gan: dayGan,
      element: dayElement,
      yinYang: GAN_YIN_YANG[dayGan] ?? '',
    },
    monthCommand: {
      branch: month.zhi,
      ganZhi: month.ganZhi,
      monthName: seasonal.monthName,
      season: seasonal.season,
      seasonState: dayState,
      seasonScore,
    },
    factors,
    supportingFactors,
    restrainingFactors,
    rootAnalysis,
    scores: {
      season: seasonScore,
      visibleStems: Math.round(visibleStems * 10) / 10,
      hiddenStems: Math.round(hiddenStems * 10) / 10,
      support: Math.round(support * 10) / 10,
      restrain: Math.round(restrain * 10) / 10,
      total,
    },
    result,
    confidence,
    methodology:
      '固定规则模型：月令季节状态按旺+3/相+2/休0/囚-2/死-3；其他已知天干按同我或生我+1、我生/我克/克我-1；地支藏干按主气0.6/中气0.3/余气0.2乘以同一关系符号。总分=月令+天干+藏干。总分≥+2为偏强，≤-2为偏弱，其余为中和。规则和阈值均为本系统定义。',
    limitations,
    note: '偏强/偏弱只描述本规则模型下的生扶与克泄耗对比，不代表吉凶；未提供喜用神。',
  };
}
