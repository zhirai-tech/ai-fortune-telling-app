import { randomUUID } from 'node:crypto';
import { Solar } from 'lunar-typescript';
import { BaziError } from './errors.js';
import { calculateDaYun } from './dayun.js';
import { calculateLiuNian } from './liunian.js';
import { calculateLiuYue } from './liuyue.js';
import { buildHiddenStemDetails } from './hidden-stems.js';
import { calculateSeasonalStrength } from './seasonal-strength.js';
import { analyzeDayMasterStrength } from './daymaster-strength.js';
import { analyzeFavorableElements } from './favorable-elements.js';
import { analyzePatterns } from './pattern-analysis.js';
import { analyzeOverallInterpretation } from './overall-interpretation.js';
import { CURRENT_BAZI_SCHEMA_VERSION } from './history-schema.js';
import type {
  BaziChart,
  BaziGender,
  BaziInput,
  BaziPillar,
  BaziPillarKey,
  BaziTimePrecision,
  WuXingElement,
} from './types.js';

const GAN_ELEMENT: Readonly<Record<string, string>> = {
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

const ZHI_ELEMENT: Readonly<Record<string, string>> = {
  子: '水',
  丑: '土',
  寅: '木',
  卯: '木',
  辰: '土',
  巳: '火',
  午: '火',
  未: '土',
  申: '金',
  酉: '金',
  戌: '土',
  亥: '水',
};

const PILLAR_LABEL: Readonly<Record<BaziPillarKey, string>> = {
  year: '年柱',
  month: '月柱',
  day: '日柱',
  hour: '时柱',
};

function invalid(message: string): never {
  throw new BaziError('BAZI_INVALID_DATE', message, 400);
}

function parseDate(value: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) invalid('date must use YYYY-MM-DD');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100) invalid('date must be between 1900 and 2100');
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    invalid('date is not a real calendar date');
  }
  return { year, month, day };
}

function parseTime(value: string): { hour: number; minute: number } {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new BaziError('BAZI_INVALID_TIME', 'time must use HH:mm', 400);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new BaziError('BAZI_INVALID_TIME', 'time is out of range', 400);
  }
  return { hour, minute };
}

function normalizeTimezone(value: string | undefined): string {
  const timezone = (value ?? 'Asia/Shanghai').trim();
  if (!['Asia/Shanghai', 'UTC+8', 'UTC+08:00'].includes(timezone)) {
    throw new BaziError(
      'BAZI_UNSUPPORTED_TIMEZONE',
      'Only Asia/Shanghai (UTC+8 standard time) is supported in this version',
      400,
    );
  }
  return 'Asia/Shanghai';
}

function tenGodMap(
  hiddenStems: readonly string[],
  shiShenZhi: readonly string[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (let index = 0; index < hiddenStems.length; index += 1) {
    const gan = hiddenStems[index];
    const tenGod = shiShenZhi[index];
    if (gan && tenGod) map.set(gan, tenGod);
  }
  return map;
}

function pillarFrom(
  key: BaziPillarKey,
  gan: string,
  zhi: string,
  wuXing: string,
  naYin: string,
  shiShenGan: string,
  hiddenStems: readonly string[],
  shiShenZhi: readonly string[],
): BaziPillar {
  return {
    key,
    label: PILLAR_LABEL[key],
    gan,
    zhi,
    ganZhi: `${gan}${zhi}`,
    wuXing,
    naYin,
    shiShenGan,
    hiddenStems,
    hiddenStemDetails: buildHiddenStemDetails(zhi, tenGodMap(hiddenStems, shiShenZhi)),
  };
}

function wuXingCount(
  pillars: readonly BaziPillar[],
): Record<'木' | '火' | '土' | '金' | '水', number> {
  const result = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  for (const pillar of pillars) {
    const ganElement = GAN_ELEMENT[pillar.gan];
    const zhiElement = ZHI_ELEMENT[pillar.zhi];
    if (ganElement && ganElement in result) result[ganElement as keyof typeof result] += 1;
    if (zhiElement && zhiElement in result) result[zhiElement as keyof typeof result] += 1;
  }
  return result;
}

function normalizeGender(value: BaziGender | undefined): BaziGender {
  if (value === 'male' || value === 'female' || value === 'unspecified') return value;
  return 'unspecified';
}

function normalizeText(value: string | null | undefined, field: string): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 80) {
    throw new BaziError('BAZI_INVALID_DATE', `${field} is too long (max 80)`, 400);
  }
  return trimmed;
}

function buildWuXingWithHiddenStems(pillars: readonly BaziPillar[]) {
  const counts = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  for (const pillar of pillars) {
    const ganElement = GAN_ELEMENT[pillar.gan];
    if (ganElement && ganElement in counts) counts[ganElement as keyof typeof counts] += 1;
    for (const hidden of pillar.hiddenStemDetails) {
      if (hidden.element in counts) counts[hidden.element as keyof typeof counts] += 1;
    }
  }
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const percent = {} as Record<WuXingElement, number>;
  for (const element of ['木', '火', '土', '金', '水'] as const) {
    percent[element] = total === 0 ? 0 : Math.round((counts[element] / total) * 1000) / 10;
  }
  return {
    scope:
      '四柱已知天干各计一次 + 四柱已知地支的全部藏干各计一次（不重复计地支主气，不含纳音、月令权重）',
    total,
    counts,
    percent,
    note: '这是含藏干的出现次数/比例，不等于旺衰；本版不做旺衰、喜用或格局判断。',
  };
}

function buildWuXingStats(counts: Record<WuXingElement, number>) {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const percent = {} as Record<WuXingElement, number>;
  for (const element of ['木', '火', '土', '金', '水'] as const) {
    percent[element] = total === 0 ? 0 : Math.round((counts[element] / total) * 1000) / 10;
  }
  return {
    scope: `四柱天干与地支本气，共 ${total} 个字符（不含藏干、纳音、月令权重）`,
    total,
    percent,
    strength: 'not_judged' as const,
    note: '这里只统计五行出现数量/比例，不等于旺衰判断；本版未实现旺衰。',
  };
}

export interface BaziChartOptions {
  readonly now?: Date;
}

export function createBaziChart(input: BaziInput, options: BaziChartOptions = {}): BaziChart {
  if (typeof input.date !== 'string') invalid('date is required');
  const date = parseDate(input.date);
  const timezone = normalizeTimezone(input.timezone);
  const gender = normalizeGender(input.gender);
  const birthplace = normalizeText(input.birthplace, 'birthplace');
  const country = normalizeText(input.country, 'country');
  const timeKnown = input.timeKnown === true;
  const timePrecision: BaziTimePrecision = timeKnown ? 'minute' : 'unknown';
  let time: string | null = null;
  let hour = 12;
  let minute = 0;

  if (timeKnown) {
    if (typeof input.time !== 'string' || !input.time.trim()) {
      throw new BaziError('BAZI_INVALID_TIME', 'time is required when timeKnown is true', 400);
    }
    time = input.time.trim();
    const parsed = parseTime(time);
    hour = parsed.hour;
    minute = parsed.minute;
  }

  const solar = Solar.fromYmdHms(date.year, date.month, date.day, hour, minute, 0);
  const lunar = solar.getLunar();
  const eight = lunar.getEightChar();
  // 子初换日：23:00 之后按下一日计算日柱，与时柱使用同一日干。
  eight.setSect(1);

  const year = pillarFrom(
    'year',
    eight.getYearGan(),
    eight.getYearZhi(),
    eight.getYearWuXing(),
    eight.getYearNaYin(),
    eight.getYearShiShenGan(),
    eight.getYearHideGan(),
    eight.getYearShiShenZhi(),
  );
  const month = pillarFrom(
    'month',
    eight.getMonthGan(),
    eight.getMonthZhi(),
    eight.getMonthWuXing(),
    eight.getMonthNaYin(),
    eight.getMonthShiShenGan(),
    eight.getMonthHideGan(),
    eight.getMonthShiShenZhi(),
  );
  const day = pillarFrom(
    'day',
    eight.getDayGan(),
    eight.getDayZhi(),
    eight.getDayWuXing(),
    eight.getDayNaYin(),
    eight.getDayShiShenGan(),
    eight.getDayHideGan(),
    eight.getDayShiShenZhi(),
  );
  const hourPillar = timeKnown
    ? pillarFrom(
        'hour',
        eight.getTimeGan(),
        eight.getTimeZhi(),
        eight.getTimeWuXing(),
        eight.getTimeNaYin(),
        eight.getTimeShiShenGan(),
        eight.getTimeHideGan(),
        eight.getTimeShiShenZhi(),
      )
    : null;

  const pillars = hourPillar ? [year, month, day, hourPillar] : [year, month, day];
  const now = options.now ?? new Date();
  const prevJie = lunar.getPrevJie();
  const nextJie = lunar.getNextJie();
  const daYun = calculateDaYun({
    birthSolar: solar,
    prevJie,
    nextJie,
    yearGan: year.gan,
    monthGanZhi: month.ganZhi,
    gender,
    timeKnown,
  });
  const liuNian = calculateLiuNian({ now, daYun });
  const liuYue = calculateLiuYue({ now, liuNian, daYun });
  const seasonalStrength = calculateSeasonalStrength({
    monthBranch: month.zhi,
    monthGanZhi: month.ganZhi,
  });
  const warnings: string[] = [
    '本版本不计算出生地真太阳时，出生地不参与排盘。',
    '本版本输出四柱、藏干、五行季节状态、日主强弱规则模型、扶抑候选和格局候选；最终喜用神/格局定论、小运、真太阳时仍未实现。',
    '时区固定为中国标准时间 UTC+8；输入须为标准时，不自动处理历史夏令时。',
  ];
  if (!timeKnown) {
    warnings.unshift('未提供出生时间：不生成时柱，日柱按当日 12:00 的日期计算。');
  }
  if (date.year >= 1986 && date.year <= 1991) {
    warnings.push(
      '1986–1991 年中国曾实行夏令时；若出生时间来自当时钟表，请先换算为 UTC+8 标准时。',
    );
  }
  if (birthplace || country) {
    warnings.push('出生地仅作为资料保存，未参与真太阳时、经度或时区换算。');
  }

  const chartWithoutDayMasterStrength = {
    id: `bazi-${randomUUID()}`,
    input: {
      date: input.date,
      time,
      timeKnown,
      timePrecision,
      timezone,
      gender,
      birthplace,
      country,
      calendar: 'solar',
    },
    lunar: {
      year: lunar.getYear(),
      month: lunar.getMonth(),
      day: lunar.getDay(),
      monthInChinese: lunar.getMonthInChinese(),
      dayInChinese: lunar.getDayInChinese(),
    },
    pillars: {
      year,
      month,
      day,
      hour: hourPillar,
    },
    dayMaster: {
      gan: day.gan,
      element: GAN_ELEMENT[day.gan] ?? '',
    },
    wuXing: wuXingCount(pillars),
    wuXingStats: buildWuXingStats(wuXingCount(pillars)),
    wuXingWithHiddenStems: buildWuXingWithHiddenStems(pillars),
    daYun,
    liuNian,
    liuYue,
    seasonalStrength,
    boundaries: {
      prevJie: {
        name: prevJie.getName(),
        at: prevJie.getSolar().toYmdHms(),
      },
      nextJie: {
        name: nextJie.getName(),
        at: nextJie.getSolar().toYmdHms(),
      },
    },
    rules: {
      calendar: '公历',
      yearBoundary: '立春',
      monthBoundary: '十二节',
      dayBoundary: '子初 23:00 换日',
      sect: 1,
      trueSolarTime: false,
      daylightSaving: 'not_supported',
      lunarInput: false,
      birthplaceUsed: false,
      wuXingStrength: 'not_judged',
    },
    warnings,
    computedAt: now.toISOString(),
  };
  const chartWithStrength = {
    ...chartWithoutDayMasterStrength,
    dayMasterStrength: analyzeDayMasterStrength(
      chartWithoutDayMasterStrength as unknown as BaziChart,
    ),
  } as unknown as BaziChart;
  const chartWithFavorable = {
    ...chartWithStrength,
    favorableElements: analyzeFavorableElements(chartWithStrength),
  } as unknown as BaziChart;
  const chartWithPattern = {
    ...chartWithFavorable,
    patternAnalysis: analyzePatterns(chartWithFavorable),
  } as unknown as BaziChart;
  return {
    ...chartWithPattern,
    schemaVersion: CURRENT_BAZI_SCHEMA_VERSION,
    overallInterpretation: analyzeOverallInterpretation(chartWithPattern),
  };
}
