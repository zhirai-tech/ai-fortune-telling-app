import type { BaziChart } from './types.js';

export type ConsistencySeverity = 'error' | 'warning' | 'info';
export type ConsistencyStatus = 'ok' | 'warnings' | 'inconsistent' | 'insufficient';

export interface ConsistencyIssue {
  readonly id: string;
  readonly severity: ConsistencySeverity;
  readonly source: string;
  readonly message: string;
  readonly actual: unknown;
  readonly expected: unknown;
  readonly affectsOverall: boolean;
}

export interface BaziConsistencyResult {
  readonly status: ConsistencyStatus;
  readonly issues: readonly ConsistencyIssue[];
  readonly warnings: readonly ConsistencyIssue[];
  readonly checkedSources: readonly string[];
  readonly summary: string;
}

const ELEMENTS = ['木', '火', '土', '金', '水'] as const;
type Element = (typeof ELEMENTS)[number];

const GAN_ELEMENT: Readonly<Record<string, Element>> = {
  甲: '木',
  乙: '木',
  丙: '火',
  丁: '火',
  戊: '土',
  己: '土',
  庚: '金',
  辛: '金',
  壬: '水',
  癸: '水',
};

const MONTH_SEASON: Readonly<
  Record<string, { season: '春' | '夏' | '秋' | '冬'; element: Element }>
> = {
  寅: { season: '春', element: '木' },
  卯: { season: '春', element: '木' },
  辰: { season: '春', element: '木' },
  巳: { season: '夏', element: '火' },
  午: { season: '夏', element: '火' },
  未: { season: '夏', element: '火' },
  申: { season: '秋', element: '金' },
  酉: { season: '秋', element: '金' },
  戌: { season: '秋', element: '金' },
  亥: { season: '冬', element: '水' },
  子: { season: '冬', element: '水' },
  丑: { season: '冬', element: '水' },
};

const SEASON_STATE: Readonly<Record<string, Readonly<Record<Element, string>>>> = {
  春: { 木: '旺', 火: '相', 水: '休', 金: '囚', 土: '死' },
  夏: { 火: '旺', 土: '相', 木: '休', 水: '囚', 金: '死' },
  秋: { 金: '旺', 水: '相', 土: '休', 火: '囚', 木: '死' },
  冬: { 水: '旺', 木: '相', 金: '休', 土: '囚', 火: '死' },
};

function sumPercent(percent: Readonly<Record<string, number>>): number {
  return ELEMENTS.reduce((sum, element) => sum + (percent[element] ?? 0), 0);
}

function add(
  issues: ConsistencyIssue[],
  severity: ConsistencySeverity,
  id: string,
  source: string,
  message: string,
  actual: unknown,
  expected: unknown,
  affectsOverall = true,
) {
  issues.push({ id, severity, source, message, actual, expected, affectsOverall });
}

function close(actual: number, expected: number, tolerance = 0.1): boolean {
  return Math.abs(actual - expected) <= tolerance;
}

/**
 * Independent, read-only diagnostics. It never writes to the chart, calls a
 * model, or recalculates any production field; expected values are derived
 * from the structured inputs only for verification.
 */
export function checkBaziConsistency(chart: BaziChart): BaziConsistencyResult {
  const issues: ConsistencyIssue[] = [];
  const checkedSources: string[] = [
    'chart.pillars',
    'chart.dayMaster',
    'chart.input',
    'chart.wuXingStats',
    'chart.wuXingWithHiddenStems',
    'chart.seasonalStrength',
    'chart.dayMasterStrength',
    'chart.favorableElements',
    'chart.patternAnalysis',
    'chart.overallInterpretation',
  ];
  const pillars = chart.pillars;
  const dayMaster = chart.dayMaster;
  const dayPillar = pillars?.day;
  const month = pillars?.month;
  const timeKnown = chart.input?.timeKnown;
  const hour = pillars?.hour ?? null;

  if (!pillars || !dayPillar || !month || !dayMaster) {
    add(
      issues,
      'error',
      'CORE_PILLARS_MISSING',
      'chart.pillars',
      '四柱或日主基础字段缺失，无法继续一致性检查。',
      { hasPillars: Boolean(pillars), hasDay: Boolean(dayPillar), hasMonth: Boolean(month) },
      'year/month/day 和 dayMaster 均存在',
    );
    return {
      status: 'inconsistent',
      issues,
      warnings: [],
      checkedSources,
      summary: '核心四柱字段缺失，无法完成一致性检查。',
    };
  }

  if (dayMaster.gan !== dayPillar.gan) {
    add(
      issues,
      'error',
      'DAY_MASTER_GAN_MISMATCH',
      'chart.dayMaster.gan',
      '日主天干与日柱天干不一致。',
      dayMaster.gan,
      dayPillar.gan,
    );
  }
  if (dayMaster.element !== GAN_ELEMENT[dayPillar.gan]) {
    add(
      issues,
      'error',
      'DAY_MASTER_ELEMENT_MISMATCH',
      'chart.dayMaster.element',
      '日主五行与日柱天干映射不一致。',
      dayMaster.element,
      GAN_ELEMENT[dayPillar.gan],
    );
  }
  if (timeKnown === false) {
    add(
      issues,
      'warning',
      'UNKNOWN_TIME_ACCEPTED',
      'chart.input.timeKnown',
      '出生时间未知，时柱及时支相关因素未参与；这是明确的输入限制，不判为算法错误。',
      { timeKnown, hasHour: Boolean(hour) },
      { timeKnown: false, hasHour: false },
      false,
    );
  }
  if (Boolean(hour) !== Boolean(timeKnown)) {
    add(
      issues,
      'error',
      'TIME_KNOWN_HOUR_MISMATCH',
      'chart.input.timeKnown / chart.pillars.hour',
      '出生时间完整性与时柱存在性不一致。',
      { timeKnown, hasHour: Boolean(hour) },
      { timeKnown, hasHour: timeKnown },
    );
  }

  const pillarsForStats = [pillars.year, pillars.month, pillars.day, ...(hour ? [hour] : [])];
  const hiddenDetailsAvailable = pillarsForStats.every((pillar) =>
    Array.isArray(pillar.hiddenStemDetails),
  );
  const expectedOld: Record<Element, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  const expectedHidden: Record<Element, number> = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  const expectedOldTotal = pillarsForStats.length * 2;
  if (!hiddenDetailsAvailable) {
    add(
      issues,
      'warning',
      'HIDDEN_DETAILS_MISSING',
      'chart.pillars.hiddenStemDetails',
      '部分旧记录的藏干明细缺失，跳过藏干相关精确计数核验，不视为算法错误。',
      null,
      '已知柱均存在 hiddenStemDetails',
      false,
    );
  }
  for (const pillar of pillarsForStats) {
    const ganElement = GAN_ELEMENT[pillar.gan];
    if (ganElement) {
      expectedOld[ganElement] += 1;
      expectedHidden[ganElement] += 1;
    }
    for (const hidden of pillar.hiddenStemDetails ?? []) {
      const hiddenElement = GAN_ELEMENT[hidden.gan];
      if (hiddenElement) expectedHidden[hiddenElement] += 1;
      if (hidden.role === 'main' && hiddenElement) expectedOld[hiddenElement] += 1;
    }
  }

  const oldStats = chart.wuXingStats;
  const oldCounts = chart.wuXing;
  if (!oldStats || !oldCounts) {
    add(
      issues,
      'warning',
      'OLD_STATS_MISSING',
      'chart.wuXingStats / chart.wuXing',
      '原五行统计缺失，无法核验八字符口径。',
      null,
      '存在 wuXing 和 wuXingStats',
      false,
    );
  } else if (hiddenDetailsAvailable) {
    for (const element of ELEMENTS) {
      if (oldCounts[element] !== expectedOld[element]) {
        add(
          issues,
          'error',
          'OLD_STATS_COUNT_MISMATCH',
          `chart.wuXing.${element}`,
          `原五行统计的${element}计数与四柱天干+地支主气口径不一致。`,
          oldCounts[element],
          expectedOld[element],
        );
      }
    }
    if (oldStats.total !== expectedOldTotal) {
      add(
        issues,
        'error',
        'OLD_STATS_TOTAL_MISMATCH',
        'chart.wuXingStats.total',
        '原五行统计总数不符合八字字符口径。',
        oldStats.total,
        `${pillarsForStats.length}柱×2 = ${expectedOldTotal}`,
      );
    }
    if (!close(sumPercent(oldStats.percent), 100, 0.2)) {
      add(
        issues,
        'error',
        'OLD_STATS_PERCENT_SUM',
        'chart.wuXingStats.percent',
        '原五行统计比例之和不为100%。',
        sumPercent(oldStats.percent),
        100,
      );
    }
    if (oldStats.strength !== 'not_judged') {
      add(
        issues,
        'error',
        'OLD_STATS_STRENGTH_OVERRIDE',
        'chart.wuXingStats.strength',
        '原五行统计被错误标记为已判定强弱。',
        oldStats.strength,
        'not_judged',
      );
    }
  }

  const hiddenStats = chart.wuXingWithHiddenStems;
  if (!hiddenStats) {
    add(
      issues,
      'warning',
      'HIDDEN_STATS_MISSING',
      'chart.wuXingWithHiddenStems',
      '含藏干五行统计缺失。',
      null,
      '存在 wuXingWithHiddenStems',
      false,
    );
  } else if (hiddenDetailsAvailable) {
    for (const element of ELEMENTS) {
      if (hiddenStats.counts[element] !== expectedHidden[element]) {
        add(
          issues,
          'error',
          'HIDDEN_STATS_COUNT_MISMATCH',
          `chart.wuXingWithHiddenStems.counts.${element}`,
          `含藏干统计的${element}计数与“天干+全部藏干”口径不一致；可能重复计入了地支主气。`,
          hiddenStats.counts[element],
          expectedHidden[element],
        );
      }
    }
    const expectedTotal = ELEMENTS.reduce((sum, element) => sum + expectedHidden[element], 0);
    if (hiddenStats.total !== expectedTotal) {
      add(
        issues,
        'error',
        'HIDDEN_STATS_TOTAL_MISMATCH',
        'chart.wuXingWithHiddenStems.total',
        '含藏干统计总数与天干+藏干数量不一致。',
        hiddenStats.total,
        expectedTotal,
      );
    }
    if (!close(sumPercent(hiddenStats.percent), 100, 0.2)) {
      add(
        issues,
        'error',
        'HIDDEN_STATS_PERCENT_SUM',
        'chart.wuXingWithHiddenStems.percent',
        '含藏干统计比例之和不为100%。',
        sumPercent(hiddenStats.percent),
        100,
      );
    }
    if (hiddenStats.total !== expectedOldTotal && hiddenStats.total === (oldStats?.total ?? -1)) {
      add(
        issues,
        'error',
        'STATS_SCOPE_MIXED',
        'chart.wuXingWithHiddenStems',
        '含藏干统计与原五行统计总数相同，疑似混用了统计口径。',
        hiddenStats.total,
        `含藏干统计应大于八字字符口径（未知时柱仍按已知柱计算）`,
      );
    }
  }

  const seasonal = chart.seasonalStrength;
  if (!seasonal) {
    add(
      issues,
      'warning',
      'SEASONAL_MISSING',
      'chart.seasonalStrength',
      '季节旺衰结果缺失。',
      null,
      '存在 seasonalStrength',
      false,
    );
  } else {
    const meta = MONTH_SEASON[month.zhi];
    if (!meta) {
      add(
        issues,
        'error',
        'MONTH_BRANCH_UNKNOWN',
        'chart.pillars.month.zhi',
        '月支不在固定季节表中。',
        month.zhi,
        '寅..丑',
      );
    } else {
      if (seasonal.monthBranch !== month.zhi) {
        add(
          issues,
          'error',
          'SEASON_BRANCH_MISMATCH',
          'chart.seasonalStrength.monthBranch',
          '季节旺衰使用的月支与四柱月支不一致。',
          seasonal.monthBranch,
          month.zhi,
        );
      }
      if (seasonal.season !== meta.season) {
        add(
          issues,
          'error',
          'SEASON_MISMATCH',
          'chart.seasonalStrength.season',
          '季节分组与固定表不一致。',
          seasonal.season,
          meta.season,
        );
      }
      for (const element of ELEMENTS) {
        const state = seasonal.states.find((item) => item.element === element)?.state;
        if (state !== SEASON_STATE[meta.season]?.[element]) {
          add(
            issues,
            'error',
            'SEASON_STATE_MISMATCH',
            `chart.seasonalStrength.states.${element}`,
            `${element}季节状态不符合固定表。`,
            state,
            SEASON_STATE[meta.season]?.[element],
          );
        }
      }
    }
  }

  const strength = chart.dayMasterStrength;
  if (!strength) {
    add(
      issues,
      'warning',
      'STRENGTH_MISSING',
      'chart.dayMasterStrength',
      '日主强弱结果缺失，无法核验强弱。',
      null,
      '存在 dayMasterStrength',
      false,
    );
  } else {
    const scores = strength.scores;
    const sumComponents = scores.season + scores.visibleStems + scores.hiddenStems;
    if (!close(scores.total, sumComponents)) {
      add(
        issues,
        'error',
        'STRENGTH_TOTAL_COMPONENTS',
        'dayMasterStrength.scores.total',
        '强弱总分与月令/天干/藏干分项之和不一致。',
        scores.total,
        sumComponents,
      );
    }
    const support = strength.factors
      .filter((item) => item.effect === 'support')
      .reduce((sum, item) => sum + item.contribution, 0);
    const restrain = strength.factors
      .filter((item) => item.effect === 'restrain')
      .reduce((sum, item) => sum + Math.abs(item.contribution), 0);
    if (!close(scores.support, support)) {
      add(
        issues,
        'error',
        'STRENGTH_SUPPORT_SUM',
        'dayMasterStrength.scores.support',
        '支持合计与 factors 正贡献不一致。',
        scores.support,
        support,
      );
    }
    if (!close(scores.restrain, restrain)) {
      add(
        issues,
        'error',
        'STRENGTH_RESTRAIN_SUM',
        'dayMasterStrength.scores.restrain',
        '克泄耗合计与 factors 负贡献不一致。',
        scores.restrain,
        restrain,
      );
    }
    if (!close(scores.total, scores.support - scores.restrain)) {
      add(
        issues,
        'error',
        'STRENGTH_TOTAL_BALANCE',
        'dayMasterStrength.scores.total',
        '总分不等于支持合计减克泄耗合计。',
        scores.total,
        scores.support - scores.restrain,
      );
    }
    const expectedResult = scores.total >= 2 ? '偏强' : scores.total <= -2 ? '偏弱' : '中和';
    if (strength.result !== expectedResult) {
      add(
        issues,
        'error',
        'STRENGTH_RESULT_THRESHOLD',
        'dayMasterStrength.result',
        '强弱等级不符合已声明阈值。',
        strength.result,
        expectedResult,
      );
    }
    const expectedConfidence =
      !hour || Math.abs(scores.total) < 2 ? 'low' : Math.abs(scores.total) >= 3 ? 'high' : 'medium';
    if (strength.confidence !== expectedConfidence) {
      add(
        issues,
        'error',
        'STRENGTH_CONFIDENCE_MISMATCH',
        'dayMasterStrength.confidence',
        '强弱确定性不符合当前规则。',
        strength.confidence,
        expectedConfidence,
      );
    }
    if (!hour && strength.confidence === 'high') {
      add(
        issues,
        'error',
        'STRENGTH_UNKNOWN_TIME_HIGH',
        'dayMasterStrength.confidence',
        '未知出生时间被错误标记为高确定性。',
        strength.confidence,
        'low',
      );
    }
    const rootWeight = strength.rootAnalysis.roots.reduce((sum, root) => sum + root.weight, 0);
    if (!close(strength.rootAnalysis.rootWeight, rootWeight)) {
      add(
        issues,
        'error',
        'ROOT_WEIGHT_MISMATCH',
        'dayMasterStrength.rootAnalysis.rootWeight',
        '根气总权重与根列表不一致。',
        strength.rootAnalysis.rootWeight,
        rootWeight,
      );
    }
  }

  const favorable = chart.favorableElements;
  if (!favorable) {
    add(
      issues,
      'warning',
      'FAVORABLE_MISSING',
      'chart.favorableElements',
      '扶抑候选结果缺失，属于兼容性缺字段。',
      null,
      '存在 favorableElements',
      false,
    );
  } else {
    if (favorable.final.useGod !== null || favorable.final.joyGod !== null) {
      add(
        issues,
        'error',
        'HIDDEN_FAVORABLE_FINALIZED',
        'favorableElements.final',
        '扶抑候选被错误升级为确定喜用神。',
        { useGod: favorable.final.useGod, joyGod: favorable.final.joyGod },
        { useGod: null, joyGod: null },
      );
    }
    if (favorable.climateReference.applied) {
      add(
        issues,
        'error',
        'CLIMATE_APPLIED',
        'favorableElements.climateReference.applied',
        '调候参考被错误标为已应用。',
        true,
        false,
      );
    }
    const expectedFavorable = favorable.candidates
      .filter((item) => item.status === 'favorable')
      .map((item) => item.element);
    const expectedAvoid = favorable.candidates
      .filter((item) => item.status === 'avoid')
      .map((item) => item.element);
    if (
      JSON.stringify(expectedFavorable.sort()) !==
      JSON.stringify(favorable.favorableCandidates.map((item) => item.element).sort())
    ) {
      add(
        issues,
        'error',
        'FAVORABLE_LIST_MISMATCH',
        'favorableElements.favorableCandidates',
        '扶抑候选列表与候选状态不一致。',
        favorable.favorableCandidates.map((item) => item.element),
        expectedFavorable,
      );
    }
    if (
      JSON.stringify(expectedAvoid.sort()) !==
      JSON.stringify(favorable.avoidCandidates.map((item) => item.element).sort())
    ) {
      add(
        issues,
        'error',
        'AVOID_LIST_MISMATCH',
        'favorableElements.avoidCandidates',
        '需谨慎列表与候选状态不一致。',
        favorable.avoidCandidates.map((item) => item.element),
        expectedAvoid,
      );
    }
    if (
      strength?.result === '中和' &&
      (favorable.favorableCandidates.length || favorable.avoidCandidates.length)
    ) {
      add(
        issues,
        'error',
        'NEUTRAL_HAS_CANDIDATES',
        'favorableElements',
        '日主中和却出现确定扶抑候选。',
        {
          favorable: favorable.favorableCandidates.length,
          avoid: favorable.avoidCandidates.length,
        },
        '中和时候选为空',
      );
    }
    if (
      favorable.final.status === 'rule-candidates' &&
      favorable.favorableCandidates.length === 0
    ) {
      add(
        issues,
        'error',
        'RULE_CANDIDATES_EMPTY',
        'favorableElements.final',
        '最终状态为规则候选但没有扶抑候选。',
        favorable.final.status,
        '至少一个扶抑候选',
      );
    }
    if (favorable.final.status === 'insufficient' && favorable.favorableCandidates.length > 0) {
      add(
        issues,
        'error',
        'INSUFFICIENT_HAS_FAVORABLE',
        'favorableElements.final',
        '最终状态为不可判定却存在扶抑候选。',
        favorable.final.status,
        '无扶抑候选',
      );
    }
  }

  const pattern = chart.patternAnalysis;
  if (!pattern) {
    add(
      issues,
      'warning',
      'PATTERN_MISSING',
      'chart.patternAnalysis',
      '格局候选结果缺失，属于兼容性缺字段。',
      null,
      '存在 patternAnalysis',
      false,
    );
  } else {
    const primary = pattern.final.primary;
    if (pattern.final.status === 'disputed' && primary !== null) {
      add(
        issues,
        'error',
        'PATTERN_DISPUTED_HAS_PRIMARY',
        'patternAnalysis.final',
        '争议格局却给出唯一主候选。',
        primary,
        null,
      );
    }
    if (pattern.final.status === 'not-identified' && primary !== null) {
      add(
        issues,
        'error',
        'PATTERN_NOT_IDENTIFIED_HAS_PRIMARY',
        'patternAnalysis.final',
        '未识别格局却给出主候选。',
        primary,
        null,
      );
    }
    if (
      pattern.final.status === 'insufficient' &&
      pattern.candidates.some((item) => item.status === 'satisfied')
    ) {
      add(
        issues,
        'error',
        'PATTERN_INSUFFICIENT_HAS_SATISFIED',
        'patternAnalysis.final',
        '格局状态为信息不足但存在满足透干条件的候选。',
        pattern.final.status,
        '无满足候选',
      );
    }
    if (pattern.final.status === 'not-identified' && pattern.candidates.length > 0) {
      add(
        issues,
        'error',
        'PATTERN_NOT_IDENTIFIED_HAS_CANDIDATES',
        'patternAnalysis.final',
        '未识别格局却存在格局候选。',
        pattern.candidates.length,
        0,
      );
    }
    if (pattern.final.status === 'rule-satisfied') {
      const satisfied = pattern.candidates.filter((item) => item.status === 'satisfied');
      if (satisfied.length !== 1) {
        add(
          issues,
          'error',
          'PATTERN_RULE_SATISFIED_COUNT',
          'patternAnalysis.final',
          '规则满足状态不是唯一满足候选。',
          satisfied.length,
          1,
        );
      }
      if (!primary || !satisfied.some((item) => item.name === primary)) {
        add(
          issues,
          'error',
          'PATTERN_PRIMARY_NOT_SATISFIED',
          'patternAnalysis.final.primary',
          '规则主候选不是已满足候选。',
          primary,
          satisfied.map((item) => item.name),
        );
      }
    }
    for (const candidate of pattern.candidates) {
      const hidden = pattern.monthHiddenStems.find((item) => item.gan === candidate.sourceGan);
      if (!hidden) {
        add(
          issues,
          'error',
          'PATTERN_SOURCE_GAN_MISSING',
          'patternAnalysis.candidates',
          '候选来源藏干不在月支藏干表。',
          candidate.sourceGan,
          pattern.monthHiddenStems.map((item) => item.gan),
        );
      } else {
        if (candidate.tenGod !== hidden.tenGod) {
          add(
            issues,
            'error',
            'PATTERN_TEN_GOD_MISMATCH',
            'patternAnalysis.candidates',
            '候选十神与月支藏干十神不一致。',
            candidate.tenGod,
            hidden.tenGod,
          );
        }
        if (candidate.transparent !== hidden.transparent) {
          add(
            issues,
            'error',
            'PATTERN_TRANSPARENT_MISMATCH',
            'patternAnalysis.candidates',
            '候选透干状态与月支藏干透干状态不一致。',
            candidate.transparent,
            hidden.transparent,
          );
        }
      }
    }
  }

  const overall = chart.overallInterpretation;
  if (!overall) {
    add(
      issues,
      'warning',
      'OVERALL_MISSING',
      'chart.overallInterpretation',
      '综合解读字段缺失，属于兼容性缺字段。',
      null,
      '存在 overallInterpretation',
      false,
    );
  } else {
    if (
      overall.overview.dayMaster.gan !== dayMaster.gan ||
      overall.overview.dayMaster.element !== dayMaster.element
    ) {
      add(
        issues,
        'error',
        'OVERALL_DAY_MASTER_MISMATCH',
        'overallInterpretation.overview.dayMaster',
        '综合解读日主与来源日主不一致。',
        overall.overview.dayMaster,
        { gan: dayMaster.gan, element: dayMaster.element },
      );
    }
    if (strength && overall.overview.strength) {
      if (
        overall.overview.strength.result !== strength.result ||
        !close(overall.overview.strength.total ?? NaN, strength.scores.total)
      ) {
        add(
          issues,
          'error',
          'OVERALL_STRENGTH_MISMATCH',
          'overallInterpretation.overview.strength',
          '综合解读强弱结果与阶段22不一致。',
          overall.overview.strength,
          { result: strength.result, total: strength.scores.total },
        );
      }
    }
    if (overall.favorable && favorable) {
      if (overall.favorable.useGod !== null || overall.favorable.joyGod !== null) {
        add(
          issues,
          'error',
          'OVERALL_FAVORABLE_FINALIZED',
          'overallInterpretation.favorable',
          '综合解读把 useGod/joyGod 显示为确定值。',
          { useGod: overall.favorable.useGod, joyGod: overall.favorable.joyGod },
          { useGod: null, joyGod: null },
        );
      }
      const overallCandidates = overall.favorable.candidates
        .map((item) => item.split('（')[0])
        .sort();
      const sourceCandidates = favorable.favorableCandidates.map((item) => item.element).sort();
      if (JSON.stringify(overallCandidates) !== JSON.stringify(sourceCandidates)) {
        add(
          issues,
          'error',
          'OVERALL_FAVORABLE_MISMATCH',
          'overallInterpretation.favorable.candidates',
          '综合解读扶抑候选与阶段24不一致。',
          overall.favorable.candidates,
          sourceCandidates,
        );
      }
    }
    if (overall.pattern && pattern) {
      if (
        overall.pattern.finalStatus !== pattern.final.status ||
        overall.pattern.primary !== pattern.final.primary
      ) {
        add(
          issues,
          'error',
          'OVERALL_PATTERN_MISMATCH',
          'overallInterpretation.pattern',
          '综合解读格局状态/主候选与阶段25不一致。',
          { status: overall.pattern.finalStatus, primary: overall.pattern.primary },
          { status: pattern.final.status, primary: pattern.final.primary },
        );
      }
    }
    const allowedEvidenceSources = new Set([
      'chart.dayMaster',
      'chart.pillars.month',
      'chart.seasonalStrength',
      'chart.input.timeKnown',
      'chart.wuXingStats',
      'chart.wuXingWithHiddenStems',
      'dayMasterStrength.scores',
      'dayMasterStrength.supportingFactors',
      'dayMasterStrength.restrainingFactors',
      'dayMasterStrength.rootAnalysis',
      'favorableElements.candidates',
      'favorableElements.final',
      'favorableElements.climateReference',
      'patternAnalysis.candidates',
      'patternAnalysis.final',
      'overall.missing',
    ]);
    for (const item of overall.evidence) {
      if (!allowedEvidenceSources.has(item.source)) {
        add(
          issues,
          'error',
          'OVERALL_EVIDENCE_SOURCE_UNKNOWN',
          'overallInterpretation.evidence',
          `证据来源 ${item.source} 不是已登记字段。`,
          item.source,
          [...allowedEvidenceSources],
        );
      }
    }
    const ids = overall.evidence.map((item) => item.id);
    if (new Set(ids).size !== ids.length) {
      add(
        issues,
        'error',
        'OVERALL_EVIDENCE_DUPLICATE',
        'overallInterpretation.evidence',
        '综合解读证据 id 重复。',
        ids,
        '唯一 id',
      );
    }
    const evidenceIds = new Set(ids);
    for (const section of [overall.strength, overall.favorable, overall.pattern]) {
      for (const id of section?.evidenceIds ?? []) {
        if (!evidenceIds.has(id)) {
          add(
            issues,
            'error',
            'OVERALL_EVIDENCE_REFERENCE_MISSING',
            'overallInterpretation.evidence',
            `章节引用了不存在的证据 ${id}。`,
            id,
            [...evidenceIds],
          );
        }
      }
    }
  }

  const errors = issues.filter((item) => item.severity === 'error');
  const warnings = issues.filter((item) => item.severity !== 'error');
  const status: ConsistencyStatus = errors.length
    ? 'inconsistent'
    : !favorable || !pattern || !overall || !seasonal || !strength
      ? 'insufficient'
      : warnings.length
        ? 'warnings'
        : 'ok';
  const summary = errors.length
    ? `发现 ${errors.length} 个一致性问题，${warnings.length} 个注意项。`
    : status === 'insufficient'
      ? '缺少部分分析字段，无法完成完整一致性检查；没有把缺失字段当作算法错误。'
      : status === 'warnings'
        ? `检查通过，但有 ${warnings.length} 个注意项。`
        : '所有已检查的结构化结果一致。';

  return {
    status,
    issues,
    warnings,
    checkedSources,
    summary,
  };
}
