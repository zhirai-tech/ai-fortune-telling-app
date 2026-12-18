import type { BaziChart, BaziPillarKey } from './types.js';
import type { HiddenStemRole } from './hidden-stems.js';

export type PatternStatus = 'rule-satisfied' | 'disputed' | 'insufficient' | 'not-identified';
export type PatternCandidateStatus = 'satisfied' | 'unconfirmed';
export type PatternConfidence = 'high' | 'medium' | 'low';

export interface PatternCondition {
  readonly key: string;
  readonly text: string;
  readonly required: boolean;
  readonly satisfied: boolean;
}

export interface PatternCandidate {
  readonly key: string;
  readonly name: string;
  readonly tenGod: string;
  readonly sourceGan: string;
  readonly sourceRole: HiddenStemRole;
  readonly transparent: boolean;
  readonly transparentIn: readonly string[];
  readonly status: PatternCandidateStatus;
  readonly conditions: readonly PatternCondition[];
  readonly reasons: readonly string[];
  readonly conflicts: readonly string[];
}

export interface UnsupportedPatternSource {
  readonly gan: string;
  readonly role: HiddenStemRole;
  readonly tenGod: string | null;
  readonly reason: string;
}

export interface BaziPatternAnalysis {
  readonly dayMaster: {
    readonly gan: string;
    readonly element: string;
  };
  readonly monthCommand: {
    readonly branch: string;
    readonly ganZhi: string;
    readonly monthName: string;
  };
  readonly ruleVersion: string;
  readonly supportedPatterns: readonly string[];
  readonly monthHiddenStems: readonly {
    readonly gan: string;
    readonly role: HiddenStemRole;
    readonly tenGod: string | null;
    readonly transparent: boolean;
    readonly transparentIn: readonly string[];
  }[];
  readonly candidates: readonly PatternCandidate[];
  readonly unsupported: readonly UnsupportedPatternSource[];
  readonly conflicts: readonly string[];
  readonly missingInfo: readonly string[];
  readonly final: {
    readonly status: PatternStatus;
    readonly label: string;
    readonly primary: string | null;
    readonly summary: string;
  };
  readonly confidence: PatternConfidence;
  readonly confidenceNote: string;
  readonly ruleBasis: string;
  readonly limitations: readonly string[];
}

const SUPPORTED_PATTERN_BY_TEN_GOD: Readonly<Record<string, string>> = {
  正官: '正官格',
  七杀: '七杀格',
  正财: '正财格',
  偏财: '偏财格',
  食神: '食神格',
  伤官: '伤官格',
  正印: '正印格',
  偏印: '偏印格',
};

const ROLE_LABEL: Readonly<Record<HiddenStemRole, string>> = {
  main: '主气',
  middle: '中气',
  residual: '余气',
};

const PILLAR_LABEL: Readonly<Record<BaziPillarKey, string>> = {
  year: '年柱',
  month: '月柱',
  day: '日柱',
  hour: '时柱',
};

const UNSUPPORTED_REASON: Readonly<Record<string, string>> = {
  比肩: '月令藏干十神为比肩；本版没有实现建禄格等专门规则，不强行套用八格。',
  劫财: '月令藏干十神为劫财；本版没有实现羊刃格/月劫格等专门规则，不强行套用八格。',
};

export function analyzePatterns(chart: BaziChart): BaziPatternAnalysis {
  const month = chart.pillars.month;
  const monthHidden = month.hiddenStemDetails;
  const visibleStems: { pillar: BaziPillarKey; gan: string; label: string }[] = [];
  for (const key of ['year', 'month', 'day', 'hour'] as const) {
    const pillar = chart.pillars[key];
    if (!pillar) continue;
    visibleStems.push({
      pillar: key,
      gan: pillar.gan,
      label: `${PILLAR_LABEL[key]}天干${pillar.gan}`,
    });
  }
  const exposedInFor = (gan: string) =>
    visibleStems.filter((item) => item.gan === gan).map((item) => item.label);
  const monthHiddenStems = monthHidden.map((detail) => {
    const transparentIn = exposedInFor(detail.gan);
    return {
      gan: detail.gan,
      role: detail.role,
      tenGod: detail.tenGod,
      transparent: transparentIn.length > 0,
      transparentIn,
    };
  });
  const candidates: PatternCandidate[] = [];
  const unsupported: UnsupportedPatternSource[] = [];
  const conflicts: string[] = [];

  for (const detail of monthHidden) {
    const tenGod = detail.tenGod;
    if (!tenGod) {
      unsupported.push({
        gan: detail.gan,
        role: detail.role,
        tenGod: null,
        reason: '现有十神数据未提供该藏干的十神，无法可靠识别格局。',
      });
      continue;
    }
    const patternName = SUPPORTED_PATTERN_BY_TEN_GOD[tenGod];
    if (!patternName) {
      unsupported.push({
        gan: detail.gan,
        role: detail.role,
        tenGod,
        reason:
          UNSUPPORTED_REASON[tenGod] ??
          `十神${tenGod}不在本版支持的八格范围内，不强行归入其它格局。`,
      });
      continue;
    }
    const transparentIn = exposedInFor(detail.gan);
    const transparent = transparentIn.length > 0;
    const conditions: PatternCondition[] = [
      {
        key: 'month-hidden',
        text: '该十天干为出生月支藏干',
        required: true,
        satisfied: true,
      },
      {
        key: 'supported-ten-god',
        text: `该藏干十神为${tenGod}，属于本版支持的八格范围`,
        required: true,
        satisfied: true,
      },
      {
        key: 'transparent',
        text: '该藏干天干透出于任一已知四柱天干',
        required: true,
        satisfied: transparent,
      },
      {
        key: 'main-qi',
        text: '该藏干为月令主气',
        required: false,
        satisfied: detail.role === 'main',
      },
    ];
    const reasons = [
      `月支${month.zhi}藏${detail.gan}（${ROLE_LABEL[detail.role]}），其十神为${tenGod}，对应候选${patternName}。`,
      transparent
        ? `藏干${detail.gan}透出于${transparentIn.join('、')}，满足本版透干必要条件。`
        : `藏干${detail.gan}未透出于已知四柱天干，不满足本版透干必要条件，只能标记为未确认候选。`,
    ];
    const candidateConflicts: string[] = [];
    if (!transparent) {
      candidateConflicts.push(`${detail.gan}${tenGod}未透干，不能按“已满足规则”的格局处理。`);
    }
    if (detail.role !== 'main') {
      const main = monthHidden.find((item) => item.role === 'main');
      if (main && !exposedInFor(main.gan).length) {
        candidateConflicts.push(
          `月令主气${main.gan}未透干，而由${ROLE_LABEL[detail.role]}${detail.gan}列出候选；存在取格争议。`,
        );
      }
    }
    candidates.push({
      key: `${patternName}:${detail.gan}`,
      name: patternName,
      tenGod,
      sourceGan: detail.gan,
      sourceRole: detail.role,
      transparent,
      transparentIn,
      status: transparent ? 'satisfied' : 'unconfirmed',
      conditions,
      reasons,
      conflicts: candidateConflicts,
    });
    conflicts.push(...candidateConflicts);
  }

  const satisfied = candidates.filter((candidate) => candidate.status === 'satisfied');
  const missingInfo: string[] = [];
  if (!chart.pillars.hour) {
    missingInfo.push('出生时间未知：时柱天干和时支未纳入月令透干判断。');
  }
  if (!monthHidden.length) {
    missingInfo.push('月支藏干缺失，无法进行月令格局识别。');
  }

  let finalStatus: PatternStatus;
  let primary: string | null = null;
  let finalSummary: string;
  if (!candidates.length) {
    finalStatus = 'not-identified';
    finalSummary = unsupported.length
      ? '月令藏干对应的十神不在本版支持范围，或缺少十神数据；未识别到受支持的格局。'
      : '月支没有可用于本版八格识别的藏干。';
  } else if (!satisfied.length) {
    finalStatus = 'insufficient';
    finalSummary = '月令藏干存在候选十神，但相关藏干均未透干；本版不把未透干候选定为已成立格局。';
  } else if (satisfied.length > 1) {
    finalStatus = 'disputed';
    finalSummary = '多个受支持藏干均透干，存在多个格局候选；本版不强行选择唯一格局。';
  } else {
    const only = satisfied[0];
    if (!only) {
      finalStatus = 'insufficient';
      finalSummary = '未取得可复算的格局候选。';
    } else if (only.conflicts.length) {
      finalStatus = 'disputed';
      finalSummary = '唯一满足透干条件的候选仍存在取格争议，不能作为唯一格局结论。';
    } else {
      finalStatus = 'rule-satisfied';
      primary = only.name;
      finalSummary = `只有一个受支持藏干满足本版必要条件：${only.name}。这是规则候选，不是无流派争议的最终定论。`;
    }
  }
  const confidence: PatternConfidence = !chart.pillars.hour
    ? 'low'
    : finalStatus === 'rule-satisfied'
      ? 'high'
      : finalStatus === 'not-identified'
        ? 'low'
        : 'medium';

  return {
    dayMaster: { gan: chart.dayMaster.gan, element: chart.dayMaster.element },
    monthCommand: {
      branch: month.zhi,
      ganZhi: month.ganZhi,
      monthName: `${month.zhi}月`,
    },
    ruleVersion: '1.0.0',
    supportedPatterns: Object.values(SUPPORTED_PATTERN_BY_TEN_GOD),
    monthHiddenStems,
    candidates,
    unsupported,
    conflicts,
    missingInfo,
    final: {
      status: finalStatus,
      label:
        finalStatus === 'rule-satisfied'
          ? '规则满足（非最终定论）'
          : finalStatus === 'disputed'
            ? '存在争议，无唯一格局'
            : finalStatus === 'insufficient'
              ? '信息不足，暂不判定'
              : '未识别到受支持的格局',
      primary,
      summary: finalSummary,
    },
    confidence,
    confidenceNote:
      '确定性描述规则完整度和候选稳定性，不是统计概率；本模块只做月令藏干十神八格的有限规则识别。',
    ruleBasis:
      '本版仅支持八个月令十神格候选：正官、七杀、正财、偏财、食神、伤官、正印、偏印。必要条件是月支藏干对应十神在本版范围内，并且该藏干天干透出于任一已知四柱天干。月令主气是否透干、是否有多个藏干同时透干均作为争议或候选条件展示；不采用五行数量排序，不采用 AI 补造格局。',
    limitations: [
      '未实现建禄格、羊刃格/月劫格、从格、化气格、专旺格等需要额外规则的格局。',
      '未实现地支合冲刑害、月令司令、调候成格、格局高低和吉凶判断。',
      '月令主气未透干而次级藏干透干时，只作为争议候选，不强行定格。',
      '本版结论是规则候选，不是所有命理流派的统一结论。',
      '格局名称不代表吉凶、财富、婚姻或寿命结论。',
    ],
  };
}
