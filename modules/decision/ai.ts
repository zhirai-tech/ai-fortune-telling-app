import { z } from 'zod';
import type { ChatClient, ChatUsage } from '../iching/agent/types.js';
import { buildDecisionMessages } from './prompt.js';
import type {
  AnalyzedOption,
  DecisionAction,
  DecisionAnalysis,
  DecisionIChing,
  DecisionMethod,
  DecisionUnderstanding,
  DilemmaAnalysis,
  KeyUnknown,
  ScenarioAnalysis,
  SelfExploration,
  ValidationAnalysis,
} from './types.js';

const actionSchema = z.object({
  title: z.string().min(1).max(80),
  detail: z.string().min(1).max(400),
  verify: z.string().max(240).optional().default(''),
});

const optionSchema = z.object({
  label: z.string().min(1).max(80),
  summary: z.string().min(1).max(400),
  gains: z.array(z.string().min(1).max(240)).min(1).max(5),
  costs: z.array(z.string().min(1).max(240)).min(1).max(5),
  risks: z.array(z.string().min(1).max(240)).min(1).max(5),
  fit: z.string().min(1).max(400),
  reversibility: z.string().min(1).max(300),
  unknowns: z.array(z.string().min(1).max(240)).max(5),
});

const unknownSchema = z.object({
  text: z.string().min(1).max(300),
  kind: z.enum(['user_fact', 'external', 'assumption']),
});

const dilemmaSchema = z.object({
  options: z
    .array(
      z.object({
        label: z.string().min(1).max(80),
        bestCase: z.string().min(1).max(300),
        worstCase: z.string().min(1).max(300),
        opportunityCost: z.string().min(1).max(300),
        givingUp: z.string().min(1).max(300),
        acceptableIf: z.string().min(1).max(300),
      }),
    )
    .min(1)
    .max(6),
  thirdPaths: z.array(z.string().min(1).max(240)).max(5),
  nonNegotiables: z.array(z.string().min(1).max(240)).max(5),
});

const scenarioSchema = z.object({
  options: z
    .array(
      z.object({
        label: z.string().min(1).max(80),
        optimistic: z.string().min(1).max(400),
        base: z.string().min(1).max(400),
        pessimistic: z.string().min(1).max(400),
        assumptions: z.array(z.string().min(1).max(240)).min(1).max(6),
        triggers: z.array(z.string().min(1).max(240)).max(6),
        signals: z.array(z.string().min(1).max(240)).max(6),
        continueIf: z.string().min(1).max(300),
        pauseIf: z.string().min(1).max(300),
        exitIf: z.string().min(1).max(300),
      }),
    )
    .min(1)
    .max(6),
  sharedAssumptions: z.array(z.string().min(1).max(300)).max(5),
});

const selfSchema = z.object({
  statedGoals: z.array(z.string().min(1).max(240)).max(6),
  concerns: z.array(z.string().min(1).max(240)).max(6),
  valueConflicts: z.array(z.string().min(1).max(300)).max(6),
  boundaries: z.array(z.string().min(1).max(300)).max(6),
  questions: z.array(z.string().min(1).max(300)).max(8),
});

const validationSchema = z.object({
  items: z
    .array(
      z.object({
        assumption: z.string().min(1).max(300),
        action: z.string().min(1).max(400),
        signal: z.string().min(1).max(300),
        decisionRule: z.string().min(1).max(300),
        cost: z.string().min(1).max(200),
      }),
    )
    .min(1)
    .max(6),
});

const outputSchema = z.object({
  summary: z.string().min(10).max(800),
  options: z.array(optionSchema).min(1).max(6),
  keyUnknowns: z.array(unknownSchema).max(8),
  recommendation: z.string().min(5).max(800),
  actions: z.array(actionSchema).min(1).max(6),
  reviewQuestions: z.array(z.string().min(1).max(300)).min(1).max(8),
  ichingReflection: z.string().max(1200).optional().default(''),
  dilemma: dilemmaSchema.optional(),
  scenarios: scenarioSchema.optional(),
  selfExploration: selfSchema.optional(),
  validationPlan: validationSchema.optional(),
});

const METHOD_ROLE: Record<DecisionMethod, string> = {
  compare: '比较方案之间的收益、代价、风险和适配条件',
  dilemma: '比较两边的最好/最坏结果、机会成本和不可妥协条件，并寻找第三条路径',
  scenario: '拆解关键假设、三种情景、触发条件和继续/暂停/退出条件',
  self: '整理用户明确表达的目标、顾虑、价值冲突和底线',
  action: '设计低成本验证动作、观察信号和后续判断规则',
  iching: '用真实起卦和正式资料提供传统文化反思',
};

function extractJson(content: string): string {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('decision model returned no JSON object');
  return cleaned.slice(start, end + 1);
}

function normalizeAnalysis(
  parsed: z.infer<typeof outputSchema>,
  understanding: DecisionUnderstanding,
  methods: readonly DecisionMethod[],
): DecisionAnalysis {
  const byLabel = new Map(parsed.options.map((option) => [option.label, option]));
  const options: AnalyzedOption[] = understanding.options.map((option) => {
    const found = byLabel.get(option.label);
    if (found) return found;
    return {
      label: option.label,
      summary: '模型没有为这个方向给出独立分析，暂按未知处理。',
      gains: ['需要进一步确认'],
      costs: ['需要进一步确认'],
      risks: ['模型输出不完整，不能据此下结论'],
      fit: '未知',
      reversibility: '未知',
      unknowns: ['模型没有覆盖这个方向'],
    };
  });
  const keyUnknowns: KeyUnknown[] = parsed.keyUnknowns;
  const actions: DecisionAction[] = parsed.actions.map((action) => ({
    title: action.title,
    detail: action.detail,
    ...(action.verify ? { verify: action.verify } : {}),
  }));

  const dilemma: DilemmaAnalysis | undefined = parsed.dilemma;
  const scenarios: ScenarioAnalysis | undefined = parsed.scenarios;
  const selfExploration: SelfExploration | undefined = parsed.selfExploration;
  const validationPlan: ValidationAnalysis | undefined = parsed.validationPlan;

  const safeSummary =
    `当前要处理的是「${understanding.problem}」。` +
    `系统看到 ${understanding.options.length} 个候选方向；` +
    `最需要先确认的是「${understanding.unknowns[0] ?? '关键限制条件'}」。` +
    '模型给出的方案分析属于推断，不是已验证事实。';

  return {
    summary: safeSummary,
    options,
    keyUnknowns,
    recommendation: parsed.recommendation,
    actions,
    reviewQuestions: parsed.reviewQuestions,
    facts: [
      `用户原始问题：${understanding.problem}`,
      ...(understanding.context ? [`用户补充：${understanding.context}`] : []),
      ...understanding.options
        .filter((option) => option.source === 'user')
        .map((option) => `用户明确给出的方向：${option.label}`),
    ],
    inferences: [
      '以上方案分析由本地模型生成，属于推断，不是已验证事实。',
      ...understanding.options
        .filter((option) => option.source === 'suggested')
        .map((option) => `「${option.label}」是系统推测的候选路径。`),
    ],
    ...(dilemma ? { dilemma } : {}),
    ...(scenarios ? { scenarios } : {}),
    ...(selfExploration ? { selfExploration } : {}),
    ...(validationPlan ? { validationPlan } : {}),
    basis: {
      userProvided: [
        `原始问题：${understanding.problem}`,
        ...(understanding.context ? [`用户补充：${understanding.context}`] : []),
      ],
      verified: [],
      inferences: [
        '方案分析与建议由本地模型生成，属于推断。',
        ...understanding.options
          .filter((option) => option.source === 'suggested')
          .map((option) => `「${option.label}」是系统推测。`),
      ],
      assumptions: [...understanding.unknowns, '模型没有获得外部数据或事实核查能力。'],
      unknowns: understanding.unknowns,
      unverifiedClaims: [],
    },
    methodPlan: methods.map((method) => ({ method, role: METHOD_ROLE[method] })),
  };
}

export interface AiDecisionResult {
  readonly analysis: DecisionAnalysis;
  readonly ichingReflection: string;
  readonly model: string;
  readonly elapsedMs: number;
  readonly usage?: ChatUsage;
}

export async function analyzeWithModel(
  client: ChatClient,
  model: string,
  understanding: DecisionUnderstanding,
  methods: readonly DecisionMethod[],
  iching: DecisionIChing | undefined,
): Promise<AiDecisionResult> {
  const result = await client.chat(model, buildDecisionMessages(understanding, methods, iching), {
    label: 'decision.analyze',
    temperature: 0.25,
    maxTokens: 1700,
    responseFormat: true,
  });
  let parsed: z.infer<typeof outputSchema>;
  try {
    parsed = outputSchema.parse(JSON.parse(extractJson(result.content)));
  } catch {
    throw new Error('decision model output failed schema validation');
  }

  if (methods.includes('scenario') && !parsed.scenarios) {
    throw new Error('decision model omitted scenarios');
  }
  if (methods.includes('dilemma') && !parsed.dilemma) {
    throw new Error('decision model omitted dilemma analysis');
  }
  if (methods.includes('self') && !parsed.selfExploration) {
    throw new Error('decision model omitted self exploration');
  }
  if (methods.includes('action') && !parsed.validationPlan) {
    throw new Error('decision model omitted validation plan');
  }

  return {
    analysis: normalizeAnalysis(parsed, understanding, methods),
    ichingReflection: parsed.ichingReflection?.trim() ?? '',
    model: result.model,
    elapsedMs: result.elapsedMs,
    ...(result.usage ? { usage: result.usage } : {}),
  };
}
