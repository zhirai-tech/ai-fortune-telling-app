export type TarotArcana = 'major' | 'minor';
export type TarotSuit = 'wands' | 'cups' | 'swords' | 'pentacles';
export type TarotOrientation = 'upright' | 'reversed';

export interface TarotCard {
  readonly id: string;
  readonly name: string;
  readonly englishName: string;
  readonly arcana: TarotArcana;
  readonly suit: TarotSuit | null;
  readonly rank: string | null;
  readonly upright: string;
  readonly reversed: string;
}

interface MajorInput {
  readonly name: string;
  readonly englishName: string;
  readonly upright: string;
  readonly reversed: string;
}

const MAJOR: readonly MajorInput[] = [
  {
    name: '愚者',
    englishName: 'The Fool',
    upright: '新的开始、自由与冒险，允许自己先迈出一步。',
    reversed: '冲动、准备不足或害怕开始，先看清风险再行动。',
  },
  {
    name: '魔术师',
    englishName: 'The Magician',
    upright: '资源与行动力齐备，把想法落到具体计划上。',
    reversed: '工具很多但未聚焦，注意夸大或操控。',
  },
  {
    name: '女祭司',
    englishName: 'The High Priestess',
    upright: '直觉、内在知识与等待，答案可能还不适合说破。',
    reversed: '忽视直觉、信息不透明，或过度压抑感受。',
  },
  {
    name: '皇后',
    englishName: 'The Empress',
    upright: '滋养、丰盛与创造力，适合照顾关系和身体。',
    reversed: '过度付出、依赖或创造力受阻，先照顾自己。',
  },
  {
    name: '皇帝',
    englishName: 'The Emperor',
    upright: '秩序、边界与掌控，用规则和结构推进事情。',
    reversed: '僵化、控制欲或权威冲突，需要重新协商边界。',
  },
  {
    name: '教皇',
    englishName: 'The Hierophant',
    upright: '传统、学习与信念体系，可向有经验的人请教。',
    reversed: '形式主义、教条或价值观冲突，允许自己质疑。',
  },
  {
    name: '恋人',
    englishName: 'The Lovers',
    upright: '关系、选择与价值一致，需要真诚面对取舍。',
    reversed: '选择困难、关系失衡或价值不一致。',
  },
  {
    name: '战车',
    englishName: 'The Chariot',
    upright: '意志、方向与推进，集中力量向前。',
    reversed: '方向分散、失控或过度用力，先重新校准。',
  },
  {
    name: '力量',
    englishName: 'Strength',
    upright: '温柔的坚定、耐心与自我调节，不必硬碰硬。',
    reversed: '自我怀疑、情绪失控或过度压抑。',
  },
  {
    name: '隐士',
    englishName: 'The Hermit',
    upright: '独处、反思与内在指引，慢下来看清真正的问题。',
    reversed: '孤立、逃避或拒绝求助，适度回到连接中。',
  },
  {
    name: '命运之轮',
    englishName: 'Wheel of Fortune',
    upright: '阶段转换、机会与变化，接受无法完全控制的部分。',
    reversed: '时机不顺、重复旧模式或抗拒变化。',
  },
  {
    name: '正义',
    englishName: 'Justice',
    upright: '公平、因果与清晰判断，用事实和边界说话。',
    reversed: '偏见、逃避责任或判断失衡，重新核对事实。',
  },
  {
    name: '倒吊人',
    englishName: 'The Hanged Man',
    upright: '暂停、换位思考与必要的等待，暂时不急着下结论。',
    reversed: '无谓牺牲、拖延或拒绝改变视角。',
  },
  {
    name: '死神',
    englishName: 'Death',
    upright: '结束与转化，旧阶段真正结束，为新阶段腾出空间。',
    reversed: '抗拒结束、反复纠缠或转变未完成。',
  },
  {
    name: '节制',
    englishName: 'Temperance',
    upright: '平衡、整合与适度，把不同力量调到合适比例。',
    reversed: '失衡、过度或急于求成，先恢复节奏。',
  },
  {
    name: '恶魔',
    englishName: 'The Devil',
    upright: '欲望、依赖与束缚，看清让自己难以脱身的模式。',
    reversed: '开始松绑、识别依赖，但仍需持续练习。',
  },
  {
    name: '高塔',
    englishName: 'The Tower',
    upright: '突发变化、旧结构破裂，先处理现实损失再重建。',
    reversed: '延迟的崩塌、恐惧改变或勉强维持。',
  },
  {
    name: '星星',
    englishName: 'The Star',
    upright: '希望、疗愈与长期方向，做能持续的小事。',
    reversed: '失望、信心不足或理想脱离现实。',
  },
  {
    name: '月亮',
    englishName: 'The Moon',
    upright: '不确定、潜意识与情绪波动，避免在信息不足时定论。',
    reversed: '迷雾逐渐散开，或焦虑被压抑。',
  },
  {
    name: '太阳',
    englishName: 'The Sun',
    upright: '清晰、活力与阶段性成功，适合公开表达。',
    reversed: '延迟的成功、过度乐观或能量不足。',
  },
  {
    name: '审判',
    englishName: 'Judgement',
    upright: '回顾、召唤与重新选择，听见内心真正的决定。',
    reversed: '自我怀疑、逃避复盘或迟迟不愿回应。',
  },
  {
    name: '世界',
    englishName: 'The World',
    upright: '完成、整合与新周期，承认一个阶段已经走完。',
    reversed: '收尾未完成、差临门一脚或不愿结束。',
  },
];

const SUITS: readonly {
  id: TarotSuit;
  name: string;
  englishName: string;
  upright: string;
  reversed: string;
}[] = [
  {
    id: 'wands',
    name: '权杖',
    englishName: 'Wands',
    upright: '行动、热情与创造',
    reversed: '冲动、消耗与方向分散',
  },
  {
    id: 'cups',
    name: '圣杯',
    englishName: 'Cups',
    upright: '情感、关系与直觉',
    reversed: '情绪泛滥或逃避感受',
  },
  {
    id: 'swords',
    name: '宝剑',
    englishName: 'Swords',
    upright: '思考、沟通与判断',
    reversed: '过度思考或言语冲突',
  },
  {
    id: 'pentacles',
    name: '星币',
    englishName: 'Pentacles',
    upright: '资源、身体与现实稳定',
    reversed: '物质焦虑或进展停滞',
  },
];

const RANKS: readonly {
  key: string;
  name: string;
  englishName: string;
  upright: string;
  reversed: string;
}[] = [
  {
    key: 'ace',
    name: '王牌',
    englishName: 'Ace',
    upright: '新的机会与起点',
    reversed: '机会尚未落地或有迟疑',
  },
  {
    key: 'two',
    name: '二',
    englishName: 'Two',
    upright: '平衡、选择与初步配合',
    reversed: '失衡或难以取舍',
  },
  {
    key: 'three',
    name: '三',
    englishName: 'Three',
    upright: '初步成果与合作',
    reversed: '进展受阻或协作不顺',
  },
  {
    key: 'four',
    name: '四',
    englishName: 'Four',
    upright: '稳定、停顿与边界',
    reversed: '停滞或过度保守',
  },
  {
    key: 'five',
    name: '五',
    englishName: 'Five',
    upright: '冲突、失去与调整',
    reversed: '冲突缓和但仍有余波',
  },
  {
    key: 'six',
    name: '六',
    englishName: 'Six',
    upright: '和谐、给予与恢复',
    reversed: '不对等或依赖关系',
  },
  {
    key: 'seven',
    name: '七',
    englishName: 'Seven',
    upright: '评估、策略与耐心',
    reversed: '犹豫或自我欺骗',
  },
  {
    key: 'eight',
    name: '八',
    englishName: 'Eight',
    upright: '推进、专注与练习',
    reversed: '重复或暂时卡住',
  },
  {
    key: 'nine',
    name: '九',
    englishName: 'Nine',
    upright: '接近完成与独立',
    reversed: '焦虑或过度坚持',
  },
  {
    key: 'ten',
    name: '十',
    englishName: 'Ten',
    upright: '完成、责任与收尾',
    reversed: '负担过重或阶段结束',
  },
  {
    key: 'page',
    name: '侍从',
    englishName: 'Page',
    upright: '学习、消息与好奇',
    reversed: '不成熟或消息延迟',
  },
  {
    key: 'knight',
    name: '骑士',
    englishName: 'Knight',
    upright: '行动、追寻与投入',
    reversed: '冲动或方向偏移',
  },
  {
    key: 'queen',
    name: '皇后',
    englishName: 'Queen',
    upright: '滋养、成熟与稳定',
    reversed: '过度付出或内在失衡',
  },
  {
    key: 'king',
    name: '国王',
    englishName: 'King',
    upright: '掌控、责任与领导',
    reversed: '控制或僵化',
  },
];

const majorCards: TarotCard[] = MAJOR.map((card, index) => ({
  id: `major-${index}`,
  name: card.name,
  englishName: card.englishName,
  arcana: 'major',
  suit: null,
  rank: null,
  upright: card.upright,
  reversed: card.reversed,
}));

const minorCards: TarotCard[] = SUITS.flatMap((suit) =>
  RANKS.map((rank) => ({
    id: `${suit.id}-${rank.key}`,
    name: `${suit.name}${rank.name}`,
    englishName: `${rank.englishName} of ${suit.englishName}`,
    arcana: 'minor' as const,
    suit: suit.id,
    rank: rank.name,
    upright: `${rank.upright}，${suit.upright}。`,
    reversed: `${rank.reversed}，${suit.reversed}。`,
  })),
);

/** Fixed standard 78-card deck: 22 Major Arcana + 56 Minor Arcana. */
export const TAROT_CARDS: readonly TarotCard[] = Object.freeze([...majorCards, ...minorCards]);

export function getTarotCard(id: string): TarotCard | null {
  return TAROT_CARDS.find((card) => card.id === id) ?? null;
}

export function tarotCardName(id: string): string {
  return getTarotCard(id)?.name ?? id;
}
