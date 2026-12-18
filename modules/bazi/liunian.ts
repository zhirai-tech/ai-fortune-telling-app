import { Solar } from 'lunar-typescript';
import type { BaziDaYun, BaziDaYunStep, BaziLiuNian, BaziLiuNianYear } from './types.js';

const RANGE_BEFORE = 5;
const RANGE_AFTER = 15;
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

export function liChunAt(year: number): Solar {
  const lunar = Solar.fromYmdHms(year, 3, 1, 12, 0, 0).getLunar();
  const table = lunar.getJieQiTable();
  const liChun = table['立春'];
  if (!liChun) throw new Error(`Li Chun not found for ${year}`);
  return liChun;
}

/** Flow-year pillar after Li Chun of the target Gregorian year. */
export function liuNianGanZhi(year: number): string {
  return Solar.fromYmdHms(year, 3, 1, 12, 0, 0).getLunar().getYearInGanZhiExact();
}

function dateOnlyMs(value: string): number {
  const [year, month, day] = value
    .slice(0, 10)
    .split('-')
    .map((part) => Number(part));
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

function solarMs(solar: Solar): number {
  return (
    Date.UTC(
      solar.getYear(),
      solar.getMonth() - 1,
      solar.getDay(),
      solar.getHour(),
      solar.getMinute(),
      solar.getSecond(),
    ) - SHANGHAI_OFFSET_MS
  );
}

function currentYearInShanghai(now: Date): number {
  return Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
    }).format(now),
  );
}

function stepAssociation(
  daYun: BaziDaYun | undefined,
  from: string,
  to: string,
): Pick<BaziLiuNianYear, 'daYun' | 'association' | 'reason' | 'boundaryNote'> {
  if (!daYun || !daYun.available) {
    return {
      daYun: null,
      association: 'unavailable',
      reason: daYun?.reason || '大运未计算，无法关联。',
      boundaryNote: null,
    };
  }
  const startMs = dateOnlyMs(from);
  const endMs = dateOnlyMs(to);
  const step = daYun.steps.find(
    (candidate) =>
      startMs >= dateOnlyMs(candidate.startAt) && startMs <= dateOnlyMs(candidate.endAt),
  );
  const overlapping = daYun.steps.filter(
    (candidate: BaziDaYunStep) =>
      dateOnlyMs(candidate.startAt) > startMs && dateOnlyMs(candidate.startAt) < endMs,
  );
  const boundaryNote = overlapping.length
    ? `本流年区间内包含大运切换（${overlapping[0]?.startAt}）；此处仅按立春时刻归属，未拆分流年。`
    : null;
  if (!step) {
    return {
      daYun: null,
      association: 'outside',
      reason: '目标流年不在已计算的 10 步大运日期区间内。',
      boundaryNote,
    };
  }
  return {
    daYun: {
      index: step.index,
      ganZhi: step.ganZhi,
      startAt: step.startAt,
      endAt: step.endAt,
    },
    association: 'inside',
    reason: null,
    boundaryNote,
  };
}

export interface CalculateLiuNianOptions {
  readonly now: Date;
  readonly daYun: BaziDaYun;
}

/**
 * Flow years use Li Chun as the boundary, matching the existing year-pillar rule.
 * The selectable window is current calendar year -5 .. +15.
 */
export function calculateLiuNian(options: CalculateLiuNianOptions): BaziLiuNian {
  const currentYear = currentYearInShanghai(options.now);
  const startYear = currentYear - RANGE_BEFORE;
  const endYear = currentYear + RANGE_AFTER;
  const nowMs = options.now.getTime();
  const years: BaziLiuNianYear[] = [];
  let currentActiveYear = currentYear;

  for (let year = startYear; year <= endYear; year += 1) {
    const fromSolar = liChunAt(year);
    const toSolar = liChunAt(year + 1);
    const from = fromSolar.toYmdHms();
    const to = toSolar.toYmdHms();
    const fromMs = solarMs(fromSolar);
    const toMs = solarMs(toSolar);
    const active = nowMs >= fromMs && nowMs < toMs;
    if (active) currentActiveYear = year;
    const association = stepAssociation(options.daYun, from, to);
    years.push({
      year,
      ganZhi: liuNianGanZhi(year),
      from,
      to,
      active,
      ...association,
    });
  }

  return {
    available: true,
    currentYear,
    currentActiveYear,
    startYear,
    endYear,
    years,
    note: '流年以立春为切换边界；年份范围仅生成当前公历年 -5 到 +15。流年只提供干支和有效区间，不计算吉凶评分。',
  };
}
