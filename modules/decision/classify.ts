import type {
  DecisionMethod,
  DecisionOption,
  DecisionRequest,
  DecisionType,
  DecisionUnderstanding,
} from './types.js';

const TYPE_RULES: ReadonlyArray<{ type: DecisionType; words: readonly string[] }> = [
  {
    type: 'career',
    words: ['工作', '职业', '上班', '公司', 'offer', '辞职', '离职', '跳槽', '岗位', '老板'],
  },
  {
    type: 'business',
    words: ['创业', '项目', '合作', '合伙', '生意', '公司', '开店', '客户', '产品'],
  },
  { type: 'relationship', words: ['关系', '感情', '恋爱', '分手', '复合', '婚姻', '伴侣', '喜欢'] },
  { type: 'finance', words: ['投资', '理财', '钱', '预算', '贷款', '买房', '存款'] },
  { type: 'location', words: ['搬', '城市', '离开', '留下', '回老家', '租房', '定居'] },
  { type: 'learning', words: ['学习', '考试', '课程', '转行', '读书', '留学', '培训'] },
  { type: 'purchase', words: ['买', '消费', '下单', '换手机', '买车'] },
  { type: 'health', words: ['健康', '作息', '运动', '减肥', '睡眠', '医院', '身体'] },
];

const TYPE_LABEL: Record<DecisionType, string> = {
  career: '工作与职业',
  business: '事业与商业',
  relationship: '关系与沟通',
  finance: '财富相关',
  location: '居住与生活',
  learning: '学习与成长',
  purchase: '消费与购买',
  health: '健康与生活安排',
  other: '开放式问题',
};

const OPTION_SPLIT = /\s*(?:还是|或者|或)\s*/;

function clean(value: string): string {
  return value
    .replace(/^[，,。；;：:？?！!\s]+|[，,。；;：:？?！!\s]+$/g, '')
    .replace(/^(我|我们|到底|应该|该|要不要|该不该|是否|能不能|可不可以)\s*/g, '')
    .trim();
}

export function extractOptions(problem: string, supplied?: readonly string[]): DecisionOption[] {
  if (supplied && supplied.length > 0) {
    return supplied
      .map((item) => clean(String(item)))
      .filter(Boolean)
      .slice(0, 6)
      .map((label) => ({ label, source: 'user' as const }));
  }

  const parts = problem.split(OPTION_SPLIT).map(clean).filter(Boolean);
  if (parts.length >= 2 && parts.length <= 6) {
    return parts.map((label) => ({ label, source: 'user' as const }));
  }

  const listed = problem.match(
    /(?:三个选择|三个方案|两个选择|两个方案|选择是|选项是|方案是|方向是)[：:，,\s]*(.+)$/,
  );
  if (listed?.[1]) {
    const items = listed[1]
      .split(/[、,，;；]/)
      .map(clean)
      .filter(Boolean);
    if (items.length >= 2 && items.length <= 6) {
      return items.map((label) => ({ label, source: 'user' as const }));
    }
  }

  return [];
}

export function classifyDecision(problem: string): DecisionType {
  let best: { type: DecisionType; score: number } = { type: 'other', score: 0 };
  for (const rule of TYPE_RULES) {
    const score = rule.words.reduce((count, word) => count + (problem.includes(word) ? 1 : 0), 0);
    if (score > best.score) best = { type: rule.type, score };
  }
  return best.type;
}

export function typeLabel(type: DecisionType): string {
  return TYPE_LABEL[type];
}

function suggestedOptions(type: DecisionType): DecisionOption[] {
  const pairs: Record<DecisionType, readonly string[]> = {
    career: ['留在现在的轨道', '换到新的机会', '先准备再行动'],
    business: ['继续推进当前项目', '缩小投入试水', '暂停并重新评估'],
    relationship: ['继续沟通并调整', '先拉开距离', '设定底线后再谈'],
    finance: ['按当前方案执行', '先保留现金观察', '降低投入再试'],
    location: ['留在现在的城市', '搬到新的地方', '先去短期体验'],
    learning: ['现在开始投入', '先补基础再开始', '换一个学习路径'],
    purchase: ['现在购买', '再等一段时间', '降低预算选替代'],
    health: ['调整作息并执行', '先做检查再决定', '维持现状并观察'],
    other: ['先推进一个方向', '先收集信息', '暂时维持现状'],
  };
  return pairs[type].map((label) => ({ label, source: 'suggested' as const }));
}

function detectConstraints(problem: string, context: string): string[] {
  const text = `${problem} ${context}`;
  const out: string[] = [];
  if (/预算|多少钱|费用|成本/.test(text)) out.push('用户提到了预算或成本限制');
  if (/时间|期限|截止|来不及|尽快/.test(text)) out.push('用户提到了时间限制');
  if (/不能|不可以|底线|必须/.test(text)) out.push('用户表达了不能妥协的条件');
  if (/家人|父母|孩子|伴侣/.test(text)) out.push('决定会牵涉到身边的人');
  return out;
}

function detectRisks(problem: string, context: string): string[] {
  const text = `${problem} ${context}`;
  const out: string[] = [];
  if (/怕|担心|风险|失败|后悔/.test(text)) out.push('用户已经表达了对失败或后悔的担心');
  if (/钱|投资|贷款/.test(text)) out.push('涉及金钱，需要先确认最坏损失');
  if (/工作|项目|创业/.test(text)) out.push('可能影响收入和职业连续性');
  if (/分手|离婚|关系/.test(text)) out.push('可能影响重要关系，需要谨慎表达');
  return out;
}

export function buildUnderstanding(
  request: DecisionRequest,
  problem: string,
  decisionType: DecisionType,
  options: DecisionOption[],
  clarificationAnswers: readonly string[],
): DecisionUnderstanding {
  const context = [request.context?.trim(), ...clarificationAnswers.map((a) => a.trim())]
    .filter(Boolean)
    .join('；');
  const unknowns: string[] = [];
  if (!context) {
    unknowns.push('当前处境和最关键的限制条件还不完整');
  }
  if (options.length >= 2 && options.every((option) => option.source === 'suggested')) {
    unknowns.push('这些方向是系统根据问题推测的，不一定等于用户真正拥有的选项');
  }
  if (decisionType === 'career') unknowns.push('新机会是否真实存在，以及现有工作的真实问题');
  if (decisionType === 'relationship') unknowns.push('对方真实想法，以及双方是否愿意继续沟通');
  if (decisionType === 'business') unknowns.push('可承受的投入上限和最短验证周期');
  if (decisionType === 'finance') unknowns.push('最坏亏损承受能力和流动性需求');
  if (decisionType === 'health') unknowns.push('专业医疗意见；本系统不替代医生');

  const confidence: DecisionUnderstanding['confidence'] =
    options.length >= 2 && context.length >= 10
      ? 'high'
      : options.length >= 2 || context.length >= 10
        ? 'medium'
        : 'low';

  const reversibility: DecisionUnderstanding['reversibility'] =
    /辞职|离婚|卖房|投资|移民|退学/.test(problem)
      ? 'hard'
      : /试用|聊聊|小规模|先试|短期/.test(`${problem} ${context}`)
        ? 'easy'
        : options.length >= 2
          ? 'moderate'
          : 'unknown';

  return {
    problem,
    goal: `厘清「${problem}」的选择与代价`,
    decisionType,
    context,
    options: options.length >= 2 ? options : suggestedOptions(decisionType),
    constraints: detectConstraints(problem, context),
    knownRisks: detectRisks(problem, context),
    unknowns,
    reversibility,
    confidence,
    source: 'local',
  };
}

export function clarifyingQuestion(
  request: DecisionRequest,
  understanding: DecisionUnderstanding,
): string | null {
  if (request.skipClarification) return null;
  if (request.clarifications && request.clarifications.some((item) => item.answer.trim()))
    return null;
  if (request.method && request.method !== 'auto' && request.method !== 'iching') return null;
  if (request.method === 'iching' || request.useIChing) return null;
  if (understanding.confidence === 'high') return null;

  switch (understanding.decisionType) {
    case 'career':
      return '你现在考虑这件事，主要是因为发展空间、薪资待遇、工作环境，还是已经有新的机会？';
    case 'relationship':
      return '现在最卡住你的，是对方的真实想法、你们反复出现的冲突，还是你自己也不确定要不要继续？';
    case 'business':
      return '这件事现在最大的限制是什么：可投入的钱、可投入的时间，还是能承受的最大损失？';
    case 'finance':
      return '这笔钱如果出现最坏情况，你能承受多大的损失，短期内又是否必须动用它？';
    case 'location':
      return '你更想解决的是工作机会、生活成本，还是想离开现在熟悉的环境？';
    case 'learning':
      return '你更在意尽快开始、拿到结果，还是先确认这条路是否真的适合自己？';
    case 'purchase':
      return '这件东西是现在就需要，还是可以等一等？预算上限大概是多少？';
    case 'health':
      return '这个决定是否已经有医生或专业人士给过建议？现在最影响你的是时间、费用，还是效果不确定？';
    default:
      return '如果只能补充一个信息，哪一个事实最可能改变你的选择？';
  }
}

export function recommendMethods(
  type: DecisionType,
  options: readonly DecisionOption[],
  request: DecisionRequest,
): DecisionMethod[] {
  if (request.method === 'iching') return ['iching'];
  if (request.method && request.method !== 'auto') return [request.method];

  const methods: DecisionMethod[] = [];
  if (options.length >= 3) methods.push('compare', 'scenario');
  else if (options.length === 2) methods.push('dilemma', 'compare');
  else methods.push('compare', 'action');

  if (type === 'relationship') methods.unshift('self');
  if (type === 'business') methods.push('scenario');
  if (type === 'career' || type === 'purchase' || type === 'finance') methods.push('action');
  if (type === 'health') methods.push('action');
  return [...new Set(methods)].slice(0, 4);
}

export const MAX_CLARIFICATIONS = 3;

const CLARIFICATION_QUEUE: Record<DecisionType, readonly string[]> = {
  career: [
    '你现在考虑这件事，主要是因为发展空间、薪资待遇、工作环境，还是已经有新的机会？',
    '如果只看未来 12 个月，你最想保住什么、最想改变什么？',
    '你需要在什么时间前做决定？如果一直不决定，会发生什么？',
  ],
  relationship: [
    '现在最卡住你的，是对方的真实想法、你们反复出现的冲突，还是你自己也不确定要不要继续？',
    '如果这段关系继续下去，你最希望它发生的一个具体变化是什么？',
    '你的底线是什么？什么情况出现时，你会决定停止？',
  ],
  business: [
    '这件事现在最大的限制是什么：可投入的钱、可投入的时间，还是能承受的最大损失？',
    '你准备用多长时间验证这件事？验证失败时，你能接受损失到什么程度？',
    '什么信号出现时，你会选择暂停、缩小投入或退出？',
  ],
  finance: [
    '这笔钱如果出现最坏情况，你能承受多大的损失，短期内又是否必须动用它？',
    '你需要在什么时间前做决定？这笔钱还承担着其他责任吗？',
    '如果收益低于预期，你的退出条件是什么？',
  ],
  location: [
    '你更想解决的是工作机会、生活成本，还是想离开现在熟悉的环境？',
    '如果先去短期体验，你能接受多长时间、多少成本？',
    '有什么人、责任或资产是你不能随意离开的？',
  ],
  learning: [
    '你更在意尽快开始、拿到结果，还是先确认这条路是否真的适合自己？',
    '你每周能稳定投入多少时间，能接受多长的回报周期？',
    '如果学完没有达到预期，你的备选方案是什么？',
  ],
  purchase: [
    '这件东西是现在就需要，还是可以等一等？预算上限大概是多少？',
    '如果买完发现不合适，退货或转手的成本有多大？',
    '你是为了解决问题，还是为了缓解当下的情绪？',
  ],
  health: [
    '这个决定是否已经有医生或专业人士给过建议？现在最影响你的是时间、费用，还是效果不确定？',
    '如果改变习惯，你能稳定坚持的最小动作是什么？',
    '有什么症状或限制是必须先让专业人士确认的？',
  ],
  other: [
    '如果只能补充一个信息，哪一个事实最可能改变你的选择？',
    '你真正想避免的结果是什么？它发生的可能性来自哪里？',
    '有没有一个成本更低的办法，先验证你最担心的假设？',
  ],
};

export function nextClarifyingQuestion(
  type: DecisionType,
  askedQuestions: readonly string[],
  skipped: boolean,
  allowQuestions = true,
): string | null {
  if (skipped || !allowQuestions) return null;
  if (askedQuestions.length >= MAX_CLARIFICATIONS) return null;
  const queue = CLARIFICATION_QUEUE[type];
  return queue.find((question) => !askedQuestions.includes(question)) ?? null;
}

export function clarificationReasons(type: DecisionType): string {
  return type === 'health'
    ? '健康问题需要先确认专业意见和安全边界'
    : '这个信息会明显影响方案比较和行动建议';
}
