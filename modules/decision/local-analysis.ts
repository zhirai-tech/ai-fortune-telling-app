import type {
  AnalyzedOption,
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

const TYPE_GAINS: Record<DecisionUnderstanding['decisionType'], readonly string[]> = {
  career: ['可能获得新的成长空间或收入结构', '能验证自己是否真的想换轨道'],
  business: ['可能打开新的收入或合作机会', '能验证当前模式是否值得继续投入'],
  relationship: ['有机会把真实需求说清楚', '能验证双方是否愿意共同调整'],
  finance: ['能把风险和现金流拉到同一张桌上', '避免只凭情绪做大额决定'],
  location: ['可能改善生活成本、机会或状态', '能验证新环境是否适合长期停留'],
  learning: ['能积累可复用的能力', '能验证这条路是否值得继续投入'],
  purchase: ['能解决眼前的具体需求', '能提升日常效率或体验'],
  health: ['能改善当前状态', '能建立可持续的节奏'],
  other: ['能推进当前卡住的事情', '能获得新的信息'],
};

const TYPE_COSTS: Record<DecisionUnderstanding['decisionType'], readonly string[]> = {
  career: ['时间、收入和身份认同都会发生变化', '新环境不一定比现在更好'],
  business: ['需要持续投入钱、时间和注意力', '失败会消耗现金与关系'],
  relationship: ['需要面对冲突和不确定性', '可能失去现在的相处方式'],
  finance: ['可能损失本金或流动性', '会影响未来的选择空间'],
  location: ['搬家、适应和重建关系都有成本', '旧环境的机会可能被放弃'],
  learning: ['需要投入时间和学费', '短期看不到回报'],
  purchase: ['占用现金', '可能买完才发现需求并不真实'],
  health: ['改变习惯需要持续执行', '短期效果可能不明显'],
  other: ['需要投入时间和注意力', '可能错过其他选择'],
};

function optionAnalysis(
  understanding: DecisionUnderstanding,
  method: DecisionMethod,
  label: string,
): AnalyzedOption {
  const type = understanding.decisionType;
  const isScenario = method === 'scenario';
  return {
    label,
    summary: isScenario
      ? `如果把「${label}」作为主路径，先按基准情景准备，不把最好情况当默认。`
      : `如果选择「${label}」，它解决的是「${understanding.goal}」的一部分，而不是全部。`,
    gains: [...TYPE_GAINS[type], `与「${label}」直接相关的收益需要先被验证`],
    costs: [...TYPE_COSTS[type]],
    risks: [
      `把「${label}」当成唯一正确答案，忽略其他可能`,
      '在关键未知信息没有补齐前一次性押注',
      ...understanding.knownRisks.slice(0, 2),
    ],
    fit:
      understanding.constraints.length > 0
        ? `需要先对照这条限制：${understanding.constraints[0]}`
        : '与目标的匹配度取决于你愿意承担的时间、金钱和关系成本',
    reversibility:
      understanding.reversibility === 'easy'
        ? '相对可逆，适合先做小规模测试'
        : understanding.reversibility === 'hard'
          ? '退出成本较高，决策前需要保留退路'
          : understanding.reversibility === 'moderate'
            ? '部分可逆，建议分阶段投入'
            : '可逆性未知，先确认退出条件',
    unknowns: understanding.unknowns.slice(0, 2),
  };
}

function keyUnknowns(understanding: DecisionUnderstanding): KeyUnknown[] {
  const out: KeyUnknown[] = understanding.unknowns.map((text) => ({
    text,
    kind: 'user_fact' as const,
  }));
  if (understanding.context) {
    out.push({
      text: '用户补充的背景尚未经过外部核实，只能作为当前分析前提',
      kind: 'assumption',
    });
  }
  out.push({
    text: '未来环境会变化，任何分析都不能替代后续反馈',
    kind: 'external',
  });
  return out.slice(0, 5);
}

const METHOD_ROLE: Record<DecisionMethod, string> = {
  compare: '比较方案之间的收益、代价、风险和适配条件',
  dilemma: '比较两边的机会成本、最坏结果和不可妥协条件，并寻找第三条路径',
  scenario: '拆解关键假设、乐观/基准/悲观情景和退出条件',
  self: '整理用户已表达的目标、顾虑、价值冲突和底线',
  action: '设计低成本验证动作、观察信号和后续判断规则',
  iching: '用真实起卦和正式资料提供传统文化反思',
};

function buildDilemma(understanding: DecisionUnderstanding): DilemmaAnalysis {
  return {
    options: understanding.options.map((option, index) => ({
      label: option.label,
      bestCase: `如果「${option.label}」走顺，最值得争取的结果需要先被具体写出来，而不是只凭期待。`,
      worstCase: `如果「${option.label}」失败，最坏结果可能是时间、金钱或关系上的损失；需要先确认自己能否承担。`,
      opportunityCost: `选择「${option.label}」意味着暂时放弃其他方向，尤其是第 ${
        index + 1
      } 个方向之外的可能性。`,
      givingUp: '需要明确为了这个方向放弃什么：现金、稳定、关系、时间，还是别的选择权。',
      acceptableIf: '只有当最坏结果可承受，并且退出条件足够清楚时，这个方向才值得继续。',
    })),
    thirdPaths:
      understanding.options.length === 2
        ? ['先做一个低成本并行验证，不马上二选一', '先把决定延后一段时间，只补关键信息']
        : [],
    nonNegotiables:
      understanding.constraints.length > 0
        ? [...understanding.constraints]
        : ['还不能确认底线时，不要做不可逆决定'],
  };
}

function buildScenarios(understanding: DecisionUnderstanding): ScenarioAnalysis {
  return {
    options: understanding.options.map((option) => ({
      label: option.label,
      optimistic: `「${option.label}」顺利推进：关键假设成立，外部条件配合。`,
      base: `「${option.label}」按正常节奏推进：有收益也有摩擦，需要边做边调整。`,
      pessimistic: `「${option.label}」遇到明显阻力：关键假设没有成立，成本上升或反馈变差。`,
      assumptions: [
        '外部机会或关系状态在可观察时间内保持大致稳定',
        '用户能投入的时间、金钱和注意力在可承受范围内',
        '关键未知项可以通过一次低成本验证获得反馈',
      ],
      triggers: ['关键假设被证伪', '成本超过预设上限', '连续两次反馈低于预期'],
      signals: ['实际时间/花费', '对方或市场的具体回应', '用户自己的持续意愿'],
      continueIf: '关键假设得到初步支持，且成本仍在可承受范围内。',
      pauseIf: '出现一次负面信号但原因不明，先暂停并补信息。',
      exitIf: '关键假设被证伪、成本超过上限，或连续两次没有达到预设信号。',
    })),
    sharedAssumptions: ['以下情景是结构化推演，不是概率预测；没有可靠数据时不虚构概率。'],
  };
}

function buildSelf(understanding: DecisionUnderstanding): SelfExploration {
  return {
    statedGoals: [understanding.goal],
    concerns: understanding.knownRisks.length
      ? [...understanding.knownRisks]
      : ['用户尚未明确说出最大的担心'],
    valueConflicts: [
      `「${understanding.options[0]?.label || '一个方向'}」与「${
        understanding.options[1]?.label || '另一个方向'
      }」可能分别满足不同的价值，需要确认哪个更不能牺牲。`,
    ],
    boundaries: understanding.constraints.length
      ? [...understanding.constraints]
      : ['用户还没有明确说出底线'],
    questions: [
      '如果没有任何人评价，你真正想选的是哪个？',
      '哪个结果即使发生，你也能接受并继续生活？',
      '你现在更想靠近什么，而不是逃离什么？',
    ],
  };
}

function buildValidation(
  understanding: DecisionUnderstanding,
  actions: DecisionAnalysis['actions'],
): ValidationAnalysis {
  return {
    items: actions.slice(0, 3).map((action, index) => ({
      assumption:
        index === 0
          ? `「${understanding.unknowns[0] || '关键未知项'}」是当前最可能改变判断的假设`
          : '当前方向的核心假设可以通过一次小规模行动验证',
      action: action.detail,
      signal: action.verify || '观察实际反馈是否与预期一致',
      decisionRule:
        index === 0
          ? '如果得到的信息推翻这个假设，就重新比较方向；如果没有推翻，再进入下一步。'
          : '如果反馈为负面且不可逆成本上升，就暂停或退出。',
      cost: '控制在一个可撤回的时间、金额或承诺范围内。',
    })),
  };
}

export function buildLocalAnalysis(
  understanding: DecisionUnderstanding,
  methods: readonly DecisionMethod[],
): DecisionAnalysis {
  const primary = methods[0] ?? 'compare';
  const options = understanding.options.map((option) =>
    optionAnalysis(understanding, primary, option.label),
  );
  const type = understanding.decisionType;
  const actionTitle =
    type === 'career'
      ? '先确认一个最关键的外部事实'
      : type === 'relationship'
        ? '安排一次不带结论的沟通'
        : type === 'business'
          ? '先做一轮低成本验证'
          : type === 'health'
            ? '先获得专业意见或做一次基础检查'
            : '先补一个会改变判断的信息';

  const summary =
    `这是「${understanding.goal}」。当前能看到 ${understanding.options.length} 个方向。` +
    `在没有补齐关键信息前，系统不替你选哪一个；先把「${understanding.unknowns[0] ?? '最关键的限制'}」弄清楚。`;

  const actions: DecisionAnalysis['actions'] = [
    {
      title: actionTitle,
      detail:
        type === 'relationship'
          ? '只问一个具体问题，不急着说服对方，也不在情绪高点做决定。'
          : '把问题缩到一个可查证的事实，避免继续在假设上打转。',
      verify: '当你得到这个事实后，是否有一个方向明显更可行？',
    },
    {
      title: '做一个可撤回的小测试',
      detail: '用最小的时间、金钱或承诺，换取真实反馈；不要在测试前扩大到不可逆投入。',
      verify: '如果反馈是负面的，你是否还能退回来？',
    },
    {
      title: '写下停止条件',
      detail: '提前写下什么情况下暂停、调整或退出，避免在情绪里不断加码。',
      verify: '条件是否具体到时间、金额或可观察的行为？',
    },
  ];

  return {
    summary,
    options,
    keyUnknowns: keyUnknowns(understanding),
    recommendation:
      understanding.confidence === 'low'
        ? '现在信息偏少，先不要做不可逆决定；补齐最关键的信息后，再比较方向。'
        : '先处理最可能改变结论的未知项，再用一个小成本动作验证，不建议一次性押注。',
    actions,
    reviewQuestions: [
      '如果只能保留一个方向，你最不愿放弃的是什么？',
      '哪个最坏结果是你能够承担、也愿意承担的？',
      `关于「${understanding.problem}」，还有哪一件事一旦知道就会改变你的选择？`,
      '你现在的决定，是在靠近目标，还是在逃离焦虑？',
    ],
    facts: [
      `用户原始问题：${understanding.problem}`,
      ...(understanding.context ? [`用户补充：${understanding.context}`] : []),
      ...understanding.options
        .filter((option) => option.source === 'user')
        .map((option) => `用户明确给出的方向：${option.label}`),
    ],
    inferences: [
      `系统将问题归类为「${type}」，这只是为了选择分析框架，不是对用户的定义。`,
      ...understanding.options
        .filter((option) => option.source === 'suggested')
        .map((option) => `「${option.label}」是系统推测的候选路径，不是用户确认的事实。`),
    ],
    ...(methods.includes('dilemma') ? { dilemma: buildDilemma(understanding) } : {}),
    ...(methods.includes('scenario') ? { scenarios: buildScenarios(understanding) } : {}),
    ...(methods.includes('self') ? { selfExploration: buildSelf(understanding) } : {}),
    ...(methods.includes('action')
      ? { validationPlan: buildValidation(understanding, actions) }
      : {}),
    basis: {
      userProvided: [
        `原始问题：${understanding.problem}`,
        ...(understanding.context ? [`用户补充：${understanding.context}`] : []),
      ],
      verified: [],
      inferences: [
        `问题被归为「${type}」，仅用于选择分析框架。`,
        ...understanding.options
          .filter((option) => option.source === 'suggested')
          .map((option) => `「${option.label}」是系统推测，不是用户确认的事实。`),
      ],
      assumptions: understanding.unknowns,
      unknowns: understanding.unknowns,
      unverifiedClaims: [],
    },
    methodPlan: methods.map((method) => ({ method, role: METHOD_ROLE[method] })),
  };
}

export function localIChingReflection(
  understanding: DecisionUnderstanding,
  iching: DecisionIChing,
): string {
  const changing =
    iching.changingLines.length === 0
      ? '本次没有变爻，卦象结构相对稳定。'
      : `本次有 ${iching.changingLines.length} 条变爻，说明事情仍在变化中。`;
  return `${changing}这些内容只作为传统文化反思，不是对「${understanding.problem}」的现实结论，也不替你在方向之间打分。可以把它当作一面镜子：如果卦象提醒你放慢、观察或调整，那具体对应到现实里，哪一个动作是现在就能做的？`;
}
