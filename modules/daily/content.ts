import type { DailyDimension, DailyDimensionKey, DailyFortune } from './types.js';

interface DimensionDefinition {
  readonly key: DailyDimensionKey;
  readonly label: string;
  readonly icon: string;
}

export const DIMENSIONS: readonly DimensionDefinition[] = [
  { key: 'wealth', label: '财富', icon: '财' },
  { key: 'health', label: '健康', icon: '健' },
  { key: 'career', label: '事业', icon: '业' },
  { key: 'love', label: '爱情', icon: '情' },
];

type Triple = readonly [summary: string, doText: string, avoidText: string];

/**
 * Curated baseline copy. It is the source of truth for the API: the local model
 * only rewrites this text, it never invents a different daily reading.
 */
export const TEXTS: Record<DailyDimensionKey, readonly Triple[]> = {
  wealth: [
    [
      '今天钱的事别急，先把账单和回款捋清楚。有人推荐机会，听完再说不。',
      '整理预算，把该收的钱收回来。',
      '冲动下单，听消息就冲。',
    ],
    [
      '正财还稳，偏财别赌。今天适合守钱，不适合听消息追涨。',
      '先保底，再做小额度尝试。',
      '借钱投资，跟风加仓。',
    ],
    [
      '今天不是发财日，是守钱日。少花没必要的钱，比想暴富有用。',
      '关掉没用的订阅，留一点现金缓冲。',
      '为了面子消费，替人垫大钱。',
    ],
    [
      '今天对钱容易走极端，付款前先停三秒。',
      '把大目标拆成小笔预算。',
      '看到折扣就囤，用花呗补窟窿。',
    ],
  ],
  health: [
    [
      '身体有点容易累，别硬撑。早睡、少久坐，比突然猛练有用。',
      '散步、拉伸、按时吃饭。',
      '熬夜、空腹咖啡、久坐不动。',
    ],
    [
      '今天状态还行，但身体已经在提醒你减负。',
      '留半小时放空，中午闭眼休息。',
      '连续加班后还高强度运动。',
    ],
    [
      '别跟自己较劲。睡不好、肩颈紧，就是让你慢一点。',
      '把睡眠放第一位，吃顿热乎的。',
      '情绪性进食，靠咖啡硬顶。',
    ],
    ['今天适合调作息，不适合猛练。', '早点收工，做点舒缓拉伸。', '突然加大训练量，熬夜后晨跑。'],
  ],
  career: [
    [
      '适合抓一件事做透，别同时开太多摊子。',
      '先完成关键任务，再开新坑。',
      '频繁切换，替别人接活。',
    ],
    [
      '沟通比闷头干更重要。把边界说清楚，后面少返工。',
      '把目标和分工讲明白。',
      '替人背锅，情绪上头发长消息。',
    ],
    [
      '有推进机会，但别抢跑。材料先备好，话想清楚再说。',
      '准备材料，约关键人聊一次。',
      '会上抢话，越级汇报。',
    ],
    [
      '今天适合复盘和补短板，不适合硬冲。',
      '整理成果，收尾一个小任务。',
      '只忙琐事，用加班感动自己。',
    ],
  ],
  love: [
    [
      '关系里别猜来猜去。有话直说，但别带刺。',
      '把需求温和说出来，先听完再回应。',
      '冷战、翻旧账、深夜做决定。',
    ],
    [
      '今天适合陪伴，不适合逼问。留一点空间和耐心。',
      '做一件小而具体的事。',
      '反复追问，拿别人做比较。',
    ],
    ['情绪容易放大，先缓一缓再沟通。', '离开现场十分钟再表达。', '当众争执，用分手威胁。'],
    [
      '今天有回暖机会。一句认真回应比长篇大论有用。',
      '主动做件小事，把感谢说出来。',
      '翻旧账，一边说没事一边生闷气。',
    ],
  ],
};

export const OVERALL: readonly string[] = [
  '今天适合做减法，别把四件事一起抓。先稳住最乱的那一块，其他慢慢来；少接一点、少想一点，反而更容易看清下一步。',
  '今天整体偏稳，不适合猛冲。先把最重要的一件事做好，其余留一点余地；节奏放慢，反而更容易抓住关键。',
  '今天的关键词是收着点。少做临时决定，少被情绪带着走；先处理眼前最具体的事，其他等看清了再动。',
  '今天不是冲刺日，是调整日。把该收的收一收，把该放的放一放；先稳住自己，再决定下一步。',
];

function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  }
  return value >>> 0;
}

function pick<T>(pool: readonly T[], seed: string): T {
  return pool[hash(seed) % pool.length] as T;
}

export function buildBaselineDimensions(dateKey: string): readonly DailyDimension[] {
  return DIMENSIONS.map((dimension) => {
    const [summary, doText, avoidText] = pick(TEXTS[dimension.key], `${dateKey}:${dimension.key}`);
    return {
      key: dimension.key,
      label: dimension.label,
      icon: dimension.icon,
      summary,
      do: doText,
      avoid: avoidText,
    };
  });
}

export function buildBaselineFortune(dateKey: string, generatedAt: string): DailyFortune {
  return {
    date: dateKey,
    overall: pick(OVERALL, `${dateKey}:overall`),
    dimensions: buildBaselineDimensions(dateKey),
    keyword: null,
    tip: null,
    source: 'baseline',
    generatedAt,
    model: null,
  };
}
