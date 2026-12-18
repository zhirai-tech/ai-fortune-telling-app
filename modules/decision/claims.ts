import type { DecisionAnalysis, DecisionUnderstanding } from './types.js';

const CLAIM_PATTERNS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: '百分比', pattern: /\d+(?:\.\d+)?\s*%|百分之[一二三四五六七八九十百\d]+/ },
  {
    label: '成功率/概率',
    pattern: /成功率|概率|胜率|收益率|回报率|增长率|存活率|必然|一定会|百分之百/,
  },
  {
    label: '外部数据',
    pattern: /市场|行业|政策|数据显示|统计|调查|研究表明|专家预测|宏观|经济环境/,
  },
  {
    label: '金额/时间数字',
    pattern: /\d+(?:\.\d+)?\s*(?:万|亿|元|块|个月|年|天|周|倍)/,
  },
];

function stringsFromAnalysis(analysis: DecisionAnalysis): string[] {
  const out: string[] = [
    analysis.summary,
    analysis.recommendation,
    ...analysis.options.flatMap((option) => [
      option.summary,
      option.fit,
      option.reversibility,
      ...option.gains,
      ...option.costs,
      ...option.risks,
      ...option.unknowns,
    ]),
    ...analysis.actions.flatMap((action) => [action.title, action.detail, action.verify || '']),
    ...analysis.reviewQuestions,
  ];
  if (analysis.dilemma) {
    for (const option of analysis.dilemma.options) {
      out.push(
        option.bestCase,
        option.worstCase,
        option.opportunityCost,
        option.givingUp,
        option.acceptableIf,
      );
    }
    out.push(...analysis.dilemma.thirdPaths, ...analysis.dilemma.nonNegotiables);
  }
  if (analysis.scenarios) {
    for (const option of analysis.scenarios.options) {
      out.push(
        option.optimistic,
        option.base,
        option.pessimistic,
        option.continueIf,
        option.pauseIf,
        option.exitIf,
        ...option.assumptions,
        ...option.triggers,
        ...option.signals,
      );
    }
    out.push(...analysis.scenarios.sharedAssumptions);
  }
  if (analysis.selfExploration) {
    out.push(
      ...analysis.selfExploration.statedGoals,
      ...analysis.selfExploration.concerns,
      ...analysis.selfExploration.valueConflicts,
      ...analysis.selfExploration.boundaries,
    );
  }
  if (analysis.validationPlan) {
    for (const item of analysis.validationPlan.items) {
      out.push(item.assumption, item.action, item.signal, item.decisionRule, item.cost);
    }
  }
  return out.map((item) => item.trim()).filter(Boolean);
}

function userText(understanding: DecisionUnderstanding): string {
  return [understanding.problem, understanding.context].filter(Boolean).join('\n');
}

/**
 * Conservative audit: specific numeric, probability and external-market claims
 * are only "grounded" when the exact fragment appears in user-provided text.
 * Everything else is surfaced as an unverified model claim, never as verified fact.
 */
export function auditUnverifiedClaims(
  analysis: DecisionAnalysis,
  understanding: DecisionUnderstanding,
): string[] {
  const context = userText(understanding);
  const found = new Set<string>();
  for (const text of stringsFromAnalysis(analysis)) {
    for (const rule of CLAIM_PATTERNS) {
      const match = text.match(rule.pattern);
      if (!match) continue;
      const fragment = match[0];
      if (context.includes(fragment)) continue;
      found.add(`[${rule.label}] ${text.slice(0, 180)}`);
      break;
    }
  }
  return [...found].slice(0, 8);
}
