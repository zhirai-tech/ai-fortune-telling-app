import type { BaziChart } from './types.js';

export type OverallStatus = 'complete' | 'partial' | 'insufficient';
export type OverallConfidence = 'high' | 'medium' | 'low';
export type EvidenceKind = 'fact' | 'rule-candidate' | 'uncertainty';

export interface OverallEvidence {
  readonly id: string;
  readonly kind: EvidenceKind;
  readonly source: string;
  readonly statement: string;
  readonly limitation: string | null;
}

export interface BaziOverallInterpretation {
  readonly available: boolean;
  readonly status: OverallStatus;
  readonly generatedFrom: {
    readonly dayMasterStrength: boolean;
    readonly favorableElements: boolean;
    readonly patternAnalysis: boolean;
    readonly timeKnown: boolean;
  };
  readonly overview: {
    readonly dayMaster: { gan: string; element: string; yinYang: string };
    readonly month: { name: string; ganZhi: string; season: string; seasonState: string };
    readonly pillars: readonly string[];
    readonly timeKnown: boolean;
    readonly statistics: {
      readonly originalScope: string;
      readonly originalTotal: number | null;
      readonly hiddenScope: string;
      readonly hiddenTotal: number | null;
    };
    readonly strength: {
      readonly result: string;
      readonly total: number | null;
      readonly confidence: string;
    } | null;
  };
  readonly strength: {
    readonly summary: string;
    readonly supporting: readonly string[];
    readonly restraining: readonly string[];
    readonly roots: readonly string[];
    readonly evidenceIds: readonly string[];
  } | null;
  readonly favorable: {
    readonly summary: string;
    readonly direction: string;
    readonly candidates: readonly string[];
    readonly avoid: readonly string[];
    readonly conflicts: readonly string[];
    readonly climate: string;
    readonly useGod: null;
    readonly joyGod: null;
    readonly finalStatus: string;
    readonly evidenceIds: readonly string[];
  } | null;
  readonly pattern: {
    readonly summary: string;
    readonly finalStatus: string;
    readonly primary: string | null;
    readonly candidates: readonly string[];
    readonly conflicts: readonly string[];
    readonly evidenceIds: readonly string[];
  } | null;
  readonly conclusion: {
    readonly summary: string;
    readonly facts: readonly string[];
    readonly candidates: readonly string[];
    readonly uncertainties: readonly string[];
    readonly cannotJudge: readonly string[];
  };
  readonly evidence: readonly OverallEvidence[];
  readonly confidence: OverallConfidence;
  readonly confidenceNote: string;
  readonly limitations: readonly string[];
}

function evidence(
  id: string,
  kind: EvidenceKind,
  source: string,
  statement: string,
  limitation: string | null = null,
): OverallEvidence {
  return { id, kind, source, statement, limitation };
}

function rootLabel(chart: BaziChart): string[] {
  return (chart.dayMasterStrength?.rootAnalysis.roots ?? []).map(
    (root) =>
      `${root.pillarLabel}${root.branch}藏${root.gan}（${root.role === 'main' ? '主气' : root.role === 'middle' ? '中气' : '余气'}，权重 ${root.weight}）`,
  );
}

function factorLabels(
  factors: readonly { label: string; relation: string; contribution: number }[],
): string[] {
  return factors.map(
    (factor) =>
      `${factor.label}（${factor.relation}，${factor.contribution > 0 ? '+' : ''}${factor.contribution}）`,
  );
}

/**
 * Integrates already-computed fields. This module must not call any pillar,
 * strength, favorable-element or pattern calculator.
 */
export function analyzeOverallInterpretation(chart: BaziChart): BaziOverallInterpretation {
  const raw = chart as Partial<BaziChart>;
  const strength = raw.dayMasterStrength;
  const favorable = raw.favorableElements;
  const pattern = raw.patternAnalysis;
  const evidenceList: OverallEvidence[] = [];
  const overviewFacts: string[] = [];
  const uncertainties: string[] = [];
  const missing: string[] = [];

  const day = chart.dayMaster;
  const month = chart.pillars.month;
  const timeKnown = chart.input.timeKnown;
  const dayMasterYinYang = chart.pillars.day.gan
    ? ((
        {
          甲: '阳',
          乙: '阴',
          丙: '阳',
          丁: '阴',
          戊: '阳',
          己: '阴',
          庚: '阳',
          辛: '阴',
          壬: '阳',
          癸: '阴',
        } as const
      )[chart.pillars.day.gan] ?? '')
    : '';
  const seasonState = chart.seasonalStrength?.states.find(
    (item) => item.element === day.element,
  )?.state;

  evidenceList.push(
    evidence(
      'chart.dayMaster',
      'fact',
      'chart.dayMaster',
      `日主为${day.gan}${day.element}（${dayMasterYinYang}）。`,
    ),
    evidence(
      'chart.pillars.month',
      'fact',
      'chart.pillars.month',
      `出生月令为${month.zhi}月（${month.ganZhi}），实际月支来自四柱排盘。`,
    ),
    evidence(
      'chart.seasonalStrength',
      'fact',
      'chart.seasonalStrength',
      `日主${day.element}在出生月令的季节状态为${seasonState ?? '未提供'}；该状态不等于整体日主强弱。`,
      '季节旺衰是月令状态表，不是完整旺衰结论。',
    ),
    evidence(
      'chart.input.timeKnown',
      'fact',
      'chart.input.timeKnown',
      timeKnown ? '出生时间已知，时柱参与排盘。' : '出生时间未知，时柱未生成，相关因素不纳入分析。',
      timeKnown ? null : '时柱缺失会降低综合解读完整性。',
    ),
  );
  overviewFacts.push(`日主${day.gan}${day.element}（${dayMasterYinYang}）`);
  overviewFacts.push(
    `出生月令${month.zhi}月（${month.ganZhi}），季节${chart.seasonalStrength?.season ?? '未提供'}`,
  );
  if (!timeKnown) {
    uncertainties.push('出生时间未知：时柱及其天干、藏干、根气未纳入。');
    missing.push('时柱');
  }

  const originalStats = chart.wuXingStats;
  const hiddenStats = chart.wuXingWithHiddenStems;
  if (originalStats && hiddenStats) {
    evidenceList.push(
      evidence(
        'chart.wuXingStats',
        'fact',
        'chart.wuXingStats',
        `原五行统计为四柱天干与地支本气口径，共${originalStats.total}个字符。`,
      ),
      evidence(
        'chart.wuXingWithHiddenStems',
        'fact',
        'chart.wuXingWithHiddenStems',
        `含藏干统计为已知天干与全部藏干口径，共${hiddenStats.total}个天干/藏干；两套口径不能混用。`,
      ),
    );
  } else {
    uncertainties.push('原五行统计或含藏干统计缺失，概览只能部分展示。');
  }

  let strengthSection: BaziOverallInterpretation['strength'] = null;
  if (strength) {
    evidenceList.push(
      evidence(
        'dayMasterStrength.scores',
        'rule-candidate',
        'dayMasterStrength.scores',
        `阶段22规则模型给出${strength.result}，规则总分${strength.scores.total}，确定性${strength.confidence}。`,
        '这是阶段22规则模型的估计，不是统计概率或唯一命理标准。',
      ),
      evidence(
        'dayMasterStrength.supportingFactors',
        'fact',
        'dayMasterStrength.supportingFactors',
        `结构化支持因素：${strength.supportingFactors.length}项；克泄耗因素：${strength.restrainingFactors.length}项。`,
      ),
      evidence(
        'dayMasterStrength.restrainingFactors',
        'fact',
        'dayMasterStrength.restrainingFactors',
        `结构化克泄耗因素：${strength.restrainingFactors.length}项。`,
      ),
      evidence(
        'dayMasterStrength.rootAnalysis',
        'rule-candidate',
        'dayMasterStrength.rootAnalysis',
        strength.rootAnalysis.hasRoot
          ? `根气：${strength.rootAnalysis.rootCount}个，总权重${strength.rootAnalysis.rootWeight}。`
          : '已知地支中没有同五行藏干根。',
      ),
    );
    const support = factorLabels(strength.supportingFactors);
    const restrain = factorLabels(strength.restrainingFactors);
    const roots = rootLabel(chart);
    strengthSection = {
      summary: `阶段22规则模型：${strength.result}（总分${strength.scores.total}，确定性${strength.confidence}）。支持${strength.scores.support}，克泄耗${strength.scores.restrain}。`,
      supporting: support,
      restraining: restrain,
      roots,
      evidenceIds: [
        'dayMasterStrength.scores',
        'dayMasterStrength.supportingFactors',
        'dayMasterStrength.restrainingFactors',
        'dayMasterStrength.rootAnalysis',
      ],
    };
    overviewFacts.push(`日主强弱规则结果为${strength.result}，总分${strength.scores.total}`);
    if (strength.confidence === 'low') {
      uncertainties.push('日主强弱确定性较低；部分因素不足或接近阈值。');
    }
  } else {
    uncertainties.push('阶段22日主强弱结果缺失，综合解读不补算强弱。');
    missing.push('dayMasterStrength');
  }

  let favorableSection: BaziOverallInterpretation['favorable'] = null;
  if (favorable) {
    evidenceList.push(
      evidence(
        'favorableElements.candidates',
        'rule-candidate',
        'favorableElements.candidates',
        `扶抑候选：${favorable.favorableCandidates.map((item) => item.element).join('、') || '无'}；需谨慎：${favorable.avoidCandidates.map((item) => item.element).join('、') || '无'}。`,
        '候选方向来自阶段24规则，不是最终喜用神。',
      ),
      evidence(
        'favorableElements.final',
        'uncertainty',
        'favorableElements.final',
        `阶段24最终状态为${favorable.final.status}；useGod和joyGod保持null。`,
        '本系统没有足够可靠规则区分喜神与用神。',
      ),
      evidence(
        'favorableElements.climateReference',
        'fact',
        'favorableElements.climateReference',
        `调候参考：${favorable.climateReference.label}；applied=${favorable.climateReference.applied}。`,
        '调候仅季节级参考，不覆盖扶抑候选。',
      ),
    );
    favorableSection = {
      summary: `${favorable.final.summary} 扶抑候选：${favorable.favorableCandidates.map((item) => item.element).join('、') || '无'}；useGod/joyGod未确定。`,
      direction: favorable.direction,
      candidates: favorable.favorableCandidates.map(
        (item) => `${item.element}（${item.relation}）`,
      ),
      avoid: favorable.avoidCandidates.map((item) => `${item.element}（${item.relation}）`),
      conflicts: favorable.conflicts,
      climate: `${favorable.climateReference.label}；是否应用：${favorable.climateReference.applied ? '是' : '否'}`,
      useGod: null,
      joyGod: null,
      finalStatus: favorable.final.status,
      evidenceIds: [
        'favorableElements.candidates',
        'favorableElements.final',
        'favorableElements.climateReference',
      ],
    };
    overviewFacts.push(`阶段24扶抑候选状态：${favorable.final.label}`);
    if (favorable.final.status !== 'rule-candidates') {
      uncertainties.push(`扶抑候选状态为“${favorable.final.label}”，不能当作最终喜用神。`);
    }
  } else {
    uncertainties.push('阶段24扶抑候选缺失，综合解读不补算喜用神。');
    missing.push('favorableElements');
  }

  let patternSection: BaziOverallInterpretation['pattern'] = null;
  if (pattern) {
    evidenceList.push(
      evidence(
        'patternAnalysis.candidates',
        'rule-candidate',
        'patternAnalysis.candidates',
        `格局候选：${pattern.candidates.map((item) => item.name).join('、') || '无'}；最终状态：${pattern.final.status}。`,
        '格局名称只是本版月令十神八格的候选，不代表吉凶或最终定格。',
      ),
      evidence(
        'patternAnalysis.final',
        'uncertainty',
        'patternAnalysis.final',
        `格局主候选为${pattern.final.primary ?? '无'}。`,
        '多个候选或主气未透时不能强行选唯一格局。',
      ),
    );
    patternSection = {
      summary: `${pattern.final.summary} 候选：${pattern.candidates.map((item) => item.name).join('、') || '无'}。`,
      finalStatus: pattern.final.status,
      primary: pattern.final.primary,
      candidates: pattern.candidates.map((item) => `${item.name}（${item.status}）`),
      conflicts: pattern.conflicts,
      evidenceIds: ['patternAnalysis.candidates', 'patternAnalysis.final'],
    };
    overviewFacts.push(`阶段25格局状态：${pattern.final.label}`);
    if (pattern.final.status !== 'rule-satisfied') {
      uncertainties.push(`格局状态为“${pattern.final.label}”，没有唯一确定格局。`);
    } else {
      uncertainties.push('格局为规则满足，但仍不是无流派争议的最终定论。');
    }
  } else {
    uncertainties.push('阶段25格局候选缺失，综合解读不补造格局。');
    missing.push('patternAnalysis');
  }

  if (missing.length) {
    evidenceList.push(
      evidence(
        'overall.missing',
        'uncertainty',
        'overall.missing',
        `综合解读缺少数据：${missing.join('、')}。`,
        '缺失部分不做补算。',
      ),
    );
  }

  const status: OverallStatus =
    !strength || !favorable || !pattern ? 'insufficient' : timeKnown ? 'complete' : 'partial';
  const confidence: OverallConfidence =
    status === 'complete' && pattern && favorable
      ? pattern.final.status === 'rule-satisfied' && favorable.final.status === 'rule-candidates'
        ? 'high'
        : 'medium'
      : 'low';

  const ruleCandidates = [
    strengthSection ? `日主强弱：${strength?.result}（阶段22规则模型，非概率）` : null,
    favorableSection
      ? `扶抑候选：${favorable?.favorableCandidates.map((item) => item.element).join('、') || '无'}（最终喜用神未定）`
      : null,
    patternSection
      ? `格局：${pattern?.final.label}；主候选${pattern?.final.primary ?? '无'}`
      : null,
  ].filter((item): item is string => Boolean(item));
  const cannotJudge = [
    '喜用神最终定论、喜神与用神区分：本系统暂不判定。',
    '格局的最终无争议定格：本版只给出有限规则候选。',
    '吉凶、财富、婚姻、寿命和人生结论：本模块不判断。',
    '地支合冲刑害、月令司令、调候细分、小运、真太阳时：未实现。',
  ];
  const summary = [
    `日主${day.gan}${day.element}（${dayMasterYinYang}），出生月令${month.zhi}月、${chart.seasonalStrength?.season ?? '季节未提供'}。`,
    strengthSection ? strengthSection.summary : '日主强弱数据缺失。',
    favorableSection
      ? `扶抑候选：${favorable?.favorableCandidates.map((item) => item.element).join('、') || '无'}；最终喜用神/用神未确定。`
      : '扶抑候选数据缺失。',
    patternSection ? `格局：${pattern?.final.label}。` : '格局数据缺失。',
    '本摘要只汇总已有结构化结果，不把候选当作最终结论，不作吉凶判断。',
  ].join('');

  return {
    available: true,
    status,
    generatedFrom: {
      dayMasterStrength: Boolean(strength),
      favorableElements: Boolean(favorable),
      patternAnalysis: Boolean(pattern),
      timeKnown,
    },
    overview: {
      dayMaster: { gan: day.gan, element: day.element, yinYang: dayMasterYinYang },
      month: {
        name: `${month.zhi}月`,
        ganZhi: month.ganZhi,
        season: chart.seasonalStrength?.season ?? '未提供',
        seasonState: seasonState ?? '未提供',
      },
      pillars: [
        chart.pillars.year.ganZhi,
        chart.pillars.month.ganZhi,
        chart.pillars.day.ganZhi,
        chart.pillars.hour?.ganZhi ?? null,
      ].filter((item): item is string => Boolean(item)),
      timeKnown,
      statistics: {
        originalScope: originalStats?.scope ?? '未提供',
        originalTotal: originalStats?.total ?? null,
        hiddenScope: hiddenStats?.scope ?? '未提供',
        hiddenTotal: hiddenStats?.total ?? null,
      },
      strength: strength
        ? {
            result: strength.result,
            total: strength.scores.total,
            confidence: strength.confidence,
          }
        : null,
    },
    strength: strengthSection,
    favorable: favorableSection,
    pattern: patternSection,
    conclusion: {
      summary,
      facts: overviewFacts,
      candidates: ruleCandidates,
      uncertainties,
      cannotJudge,
    },
    evidence: evidenceList,
    confidence,
    confidenceNote: '综合解读置信度描述已有字段的完整度和一致性，不是统计概率；不新增命理计算。',
    limitations: [
      '综合解读不重新排盘、不重新计算强弱、不重算喜用神或格局。',
      '所有规则候选保留原模块状态，不把候选提升为最终定论。',
      '旧记录缺少综合解读字段时显示缺失，不自动补算。',
      '不做吉凶、财富、婚姻、寿命或人生结论。',
    ],
  };
}
