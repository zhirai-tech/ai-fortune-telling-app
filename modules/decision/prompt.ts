import type { ChatMessage } from '../iching/agent/types.js';
import type { DecisionIChing, DecisionMethod, DecisionUnderstanding } from './types.js';

const METHOD_LABEL: Record<DecisionMethod, string> = {
  compare: '多方案比较',
  dilemma: '两难抉择',
  scenario: '情景推演',
  self: '自我探索',
  action: '行动验证',
  iching: '易经解读',
};

const METHOD_REQUIREMENT: Record<DecisionMethod, string> = {
  compare:
    'compare：对每个方案做真实的收益、代价、风险、适配条件、可逆性和未知项比较；不得编造分数。',
  dilemma:
    'dilemma：必须输出每个方向的最好结果、最坏结果、机会成本、放弃的东西、可接受条件，并给出是否存在第三条路径。',
  scenario:
    'scenario：必须输出每个方向的乐观/基准/悲观情景、关键假设、风险触发条件、可观察信号，以及继续/暂停/退出条件；没有依据不得写概率。',
  self: 'self：只整理用户明确表达的目标、顾虑、价值冲突和底线；不得推断用户心理，未表达的要写“未明确”。',
  action: 'action：必须输出验证假设、低成本动作、观察信号、判断规则和成本；行动必须可撤回。',
  iching:
    'iching：只依据提供的真实卦象和经典文本谈传统反思，不得补写原文，不得把卦象当成方案评分。',
};

function methodSection(methods: readonly DecisionMethod[]): string {
  return methods.map((method) => `- ${METHOD_REQUIREMENT[method]}`).join('\n');
}

function schemaFor(methods: readonly DecisionMethod[]): string {
  const lines = [
    '"dilemma": {"options":[{"label":"方向","bestCase":"","worstCase":"","opportunityCost":"","givingUp":"","acceptableIf":""}],"thirdPaths":[],"nonNegotiables":[]}',
    '"scenarios": {"options":[{"label":"方向","optimistic":"","base":"","pessimistic":"","assumptions":[],"triggers":[],"signals":[],"continueIf":"","pauseIf":"","exitIf":""}],"sharedAssumptions":[]}',
    '"selfExploration": {"statedGoals":[],"concerns":[],"valueConflicts":[],"boundaries":[],"questions":[]}',
    '"validationPlan": {"items":[{"assumption":"","action":"","signal":"","decisionRule":"","cost":""}]}',
  ];
  const required: string[] = [];
  if (methods.includes('dilemma')) required.push('dilemma');
  if (methods.includes('scenario')) required.push('scenarios');
  if (methods.includes('self')) required.push('selfExploration');
  if (methods.includes('action')) required.push('validationPlan');
  return `${lines.join('\n  ')}

本次必须包含的专属字段：${required.length ? required.join('、') : '无（只做方案比较）'}。
不需要的方法字段可以省略，但不得为了凑字段重复生成同一段内容。`;
}

export function buildDecisionMessages(
  understanding: DecisionUnderstanding,
  methods: readonly DecisionMethod[],
  iching?: DecisionIChing,
): readonly ChatMessage[] {
  const system = `你是一个中文决策分析助手。你要帮助用户看清问题、比较方案、识别风险，而不是替用户做人生决定。

必须遵守：
1. 只能使用用户提供的信息、给出的候选方案和真实卦象资料；不得编造用户背景、统计数据、成功率、收益率或他人想法。
2. 明确区分已知事实、用户推测和系统推断。没有依据就写“未知”。
3. 不替用户选答案，不声称某个方案一定正确。
4. 高风险主题（健康、法律、投资）必须说明需要专业人士。
5. 建议必须具体、可执行、可撤回，优先小步验证。
6. 不要使用“命中注定”“保证”“必然”等词。
7. 只输出 JSON，不要 Markdown 代码围栏。
8. 摘要只能复述用户提供的信息或明确的推断，不得添加用户没有提供的事实。
9. 组合方法时，每个字段只由对应方法负责，不要重复同一内容。

本次方法职责：
${methodSection(methods)}

基础 JSON 结构：
{
  "summary": "对当前问题、目标和核心矛盾的简洁总结",
  "options": [
    {
      "label": "必须与给定方案完全一致",
      "summary": "这个方案意味着什么",
      "gains": ["主要收益"],
      "costs": ["主要代价"],
      "risks": ["主要风险"],
      "fit": "与目标的匹配条件",
      "reversibility": "可逆性说明",
      "unknowns": ["还需要确认的信息"]
    }
  ],
  "keyUnknowns": [{"text": "最可能改变结论的未知项", "kind": "user_fact|external|assumption"}],
  "recommendation": "当前最合理的下一步，不替用户选方案",
  "actions": [{"title": "动作", "detail": "具体怎么做", "verify": "验证什么"}],
  "reviewQuestions": ["帮助用户自己判断的问题"],
  "ichingReflection": "只有在提供了真实卦象资料时才填写；否则留空",
  ${schemaFor(methods)}
}`;

  const lines = [
    `原始问题：${understanding.problem}`,
    `核心目标：${understanding.goal}`,
    `决策类型：${understanding.decisionType}`,
    `用户补充：${understanding.context || '无'}`,
    `候选方案：${understanding.options.map((option) => option.label).join(' / ')}`,
    `用户明确给出的方案：${
      understanding.options
        .filter((option) => option.source === 'user')
        .map((option) => option.label)
        .join(' / ') || '无'
    }`,
    `限制：${understanding.constraints.join('；') || '未提供'}`,
    `已有风险：${understanding.knownRisks.join('；') || '未提供'}`,
    `未知：${understanding.unknowns.join('；') || '未提供'}`,
    `分析方式：${methods.map((method) => METHOD_LABEL[method]).join(' + ')}`,
  ];

  if (iching) {
    lines.push(
      [
        '真实卦象资料（只能依据这些内容谈易经，不得补写原文）：',
        `本卦：${iching.primary.name}（${iching.primary.binary}）`,
        `变卦：${iching.relating.name}（${iching.relating.binary}）`,
        `变爻：${iching.changingLines.length ? iching.changingLines.join('、') : '无'}`,
        ...iching.citations.map(
          (item) =>
            `[${item.hexagramName} ${item.contentType}${item.position ? ` 第${item.position}爻` : ''}] ${item.text}`,
        ),
      ].join('\n'),
    );
  }

  return [
    { role: 'system', content: system },
    { role: 'user', content: lines.join('\n') },
  ];
}
