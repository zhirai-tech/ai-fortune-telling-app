export type WuXingSeasonState = '旺' | '相' | '休' | '囚' | '死';
export type WuXingSeason = '春' | '夏' | '秋' | '冬';

export interface SeasonalStateItem {
  readonly element: '木' | '火' | '土' | '金' | '水';
  readonly state: WuXingSeasonState;
  readonly rule: string;
}

export interface BaziSeasonalStrength {
  readonly available: boolean;
  readonly monthBranch: string;
  readonly monthGanZhi: string;
  readonly monthName: string;
  readonly season: WuXingSeason;
  readonly seasonElement: '木' | '火' | '金' | '水';
  readonly basis: string;
  readonly states: readonly SeasonalStateItem[];
  readonly note: string;
  readonly precision: string;
}

const MONTH_SEASON: Readonly<
  Record<string, { readonly name: string; readonly season: WuXingSeason }>
> = {
  寅: { name: '寅月', season: '春' },
  卯: { name: '卯月', season: '春' },
  辰: { name: '辰月', season: '春' },
  巳: { name: '巳月', season: '夏' },
  午: { name: '午月', season: '夏' },
  未: { name: '未月', season: '夏' },
  申: { name: '申月', season: '秋' },
  酉: { name: '酉月', season: '秋' },
  戌: { name: '戌月', season: '秋' },
  亥: { name: '亥月', season: '冬' },
  子: { name: '子月', season: '冬' },
  丑: { name: '丑月', season: '冬' },
};

const SEASON_ELEMENT: Readonly<Record<WuXingSeason, '木' | '火' | '金' | '水'>> = {
  春: '木',
  夏: '火',
  秋: '金',
  冬: '水',
};

const SEASON_STATES: Readonly<
  Record<WuXingSeason, Readonly<Record<'木' | '火' | '土' | '金' | '水', WuXingSeasonState>>>
> = {
  春: { 木: '旺', 火: '相', 水: '休', 金: '囚', 土: '死' },
  夏: { 火: '旺', 土: '相', 木: '休', 水: '囚', 金: '死' },
  秋: { 金: '旺', 水: '相', 土: '休', 火: '囚', 木: '死' },
  冬: { 水: '旺', 木: '相', 金: '休', 土: '囚', 火: '死' },
};

const ELEMENTS = ['木', '火', '土', '金', '水'] as const;

function explain(
  element: (typeof ELEMENTS)[number],
  state: WuXingSeasonState,
  seasonElement: '木' | '火' | '金' | '水',
): string {
  switch (state) {
    case '旺':
      return `月令属${seasonElement}，${element}与令同气，当令而旺`;
    case '相':
      return `月令属${seasonElement}，${seasonElement}生${element}，得令气而生，为相`;
    case '休':
      return `月令属${seasonElement}，${element}生${seasonElement}，气泄于令，为休`;
    case '囚':
      return `月令属${seasonElement}，${element}克${seasonElement}，被令反制，为囚`;
    case '死':
      return `月令属${seasonElement}，${seasonElement}克${element}，受令所克，为死`;
  }
}

export interface CalculateSeasonalStrengthOptions {
  readonly monthBranch: string;
  readonly monthGanZhi: string;
}

/**
 * Traditional fixed seasonal states by the birth month branch. This is only a
 * month-season state table; it is not a full day-master strength calculation.
 */
export function calculateSeasonalStrength(
  options: CalculateSeasonalStrengthOptions,
): BaziSeasonalStrength {
  const meta = MONTH_SEASON[options.monthBranch];
  if (!meta) {
    throw new Error(`Unknown month branch: ${options.monthBranch}`);
  }
  const seasonElement = SEASON_ELEMENT[meta.season];
  const states = ELEMENTS.map((element) => ({
    element,
    state: SEASON_STATES[meta.season][element],
    rule: explain(element, SEASON_STATES[meta.season][element], seasonElement),
  }));
  return {
    available: true,
    monthBranch: options.monthBranch,
    monthGanZhi: options.monthGanZhi,
    monthName: meta.name,
    season: meta.season,
    seasonElement,
    basis: `以出生月令${meta.name}所属${meta.season}季判定；不采用当前流月、公历月份或五行出现次数。`,
    states,
    note: '旺相休囚死只表示五行在该月令下的季节状态，不等于日主整体强弱；本版不判定强弱、喜用或格局。',
    precision:
      '月令由现有四柱排盘引擎确定；节气边界沿用该引擎的节气时刻精度，秒级差异见项目历法限制。',
  };
}
