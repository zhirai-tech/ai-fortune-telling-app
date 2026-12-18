export const ALGORITHM_IDS = ['iching', 'tarot', 'astrology', 'bazi', 'ziwei', 'qimen'] as const;
export type AlgorithmId = (typeof ALGORITHM_IDS)[number];

export type AlgorithmCapability = 'real_engine' | 'knowledge' | 'text_only' | 'unavailable';

export type AlgorithmContext = 'divination' | 'chat' | 'decision';

export interface AlgorithmDefinition {
  readonly id: AlgorithmId;
  readonly name: string;
  readonly icon: string;
  readonly description: string;
  readonly capability: AlgorithmCapability;
  readonly available: boolean;
  readonly executionPath: string | null;
  readonly requiredInputs: readonly string[];
  readonly limitations: readonly string[];
  readonly contexts: readonly AlgorithmContext[];
}

/**
 * Single authoritative algorithm capability registry.
 *
 * The frontend fetches this through GET /api/algorithms; the chat route, Agent
 * selector and Agent availability are derived from it server-side. Display-only
 * mappings (icons/card order) are allowed, but availability must not be duplicated.
 */
export const ALGORITHMS: readonly AlgorithmDefinition[] = [
  {
    id: 'iching',
    name: '易经运势',
    icon: '易',
    description: '三枚铜钱起一卦，六爻成象，看卦辞与整体解读。',
    capability: 'real_engine',
    available: true,
    executionPath: '/pages/iching.html',
    requiredInputs: ['问题'],
    limitations: ['聊天内不自动起卦；真实起卦在测算页完成。'],
    contexts: ['divination', 'chat', 'decision'],
  },
  {
    id: 'tarot',
    name: '塔罗占卜',
    icon: '塔',
    description: '抽取三张塔罗牌，看过去、现在与未来的可能走向。',
    capability: 'real_engine',
    available: true,
    executionPath: '/pages/tarot.html',
    requiredInputs: ['问题', '牌阵'],
    limitations: ['AI 解读仅供自我探索，不承诺预测未来；聊天会先完成真实抽牌。'],
    contexts: ['divination', 'chat'],
  },
  {
    id: 'astrology',
    name: '星座运势',
    icon: '星',
    description: '结合星盘与近期星象，看你的能量和注意点。',
    capability: 'unavailable',
    available: false,
    executionPath: null,
    requiredInputs: [],
    limitations: ['尚未实现星盘计算；聊天只能做一般性文字分析。'],
    contexts: ['divination', 'chat'],
  },
  {
    id: 'bazi',
    name: '八字命理',
    icon: '八',
    description: '按公历出生时间排四柱，看日主与五行结构的基础参考。',
    capability: 'real_engine',
    available: true,
    executionPath: '/pages/bazi.html',
    requiredInputs: ['出生日期', '出生时间（可选）'],
    limitations: ['仅公历、UTC+8；不支持真太阳时、大运/起运；未知时间不生成时柱。'],
    contexts: ['divination', 'chat'],
  },
  {
    id: 'ziwei',
    name: '紫微斗数',
    icon: '紫',
    description: '排十二宫命盘，看人生结构、关系与阶段重点。',
    capability: 'unavailable',
    available: false,
    executionPath: null,
    requiredInputs: [],
    limitations: ['尚未实现紫微命盘；聊天只能做一般性文字分析。'],
    contexts: ['divination', 'chat'],
  },
  {
    id: 'qimen',
    name: '奇门遁甲',
    icon: '奇',
    description: '起时盘看方位、时机和行动窗口，适合具体决策。',
    capability: 'unavailable',
    available: false,
    executionPath: null,
    requiredInputs: [],
    limitations: ['尚未实现奇门时盘；聊天只能做一般性文字分析。'],
    contexts: ['divination', 'chat'],
  },
];

export function getAlgorithm(id: string | undefined): AlgorithmDefinition | null {
  if (!id) return null;
  return ALGORITHMS.find((item) => item.id === id) ?? null;
}

export function availableAlgorithms(): readonly AlgorithmDefinition[] {
  return ALGORITHMS.filter((item) => item.available);
}
