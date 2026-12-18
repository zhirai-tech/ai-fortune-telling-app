import { Solar } from 'lunar-typescript';
import type {
  BaziDaYun,
  BaziLiuNian,
  BaziLiuYue,
  BaziLiuYueMonth,
  BaziLiuYueYear,
} from './types.js';
import { liuNianGanZhi } from './liunian.js';

const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const RANGE_BEFORE = 2;
const RANGE_AFTER = 3;

const MONTHS: readonly { branch: string; name: string; jie: string }[] = [
  { branch: '寅', name: '寅月', jie: '立春' },
  { branch: '卯', name: '卯月', jie: '惊蛰' },
  { branch: '辰', name: '辰月', jie: '清明' },
  { branch: '巳', name: '巳月', jie: '立夏' },
  { branch: '午', name: '午月', jie: '芒种' },
  { branch: '未', name: '未月', jie: '小暑' },
  { branch: '申', name: '申月', jie: '立秋' },
  { branch: '酉', name: '酉月', jie: '白露' },
  { branch: '戌', name: '戌月', jie: '寒露' },
  { branch: '亥', name: '亥月', jie: '立冬' },
  { branch: '子', name: '子月', jie: '大雪' },
  { branch: '丑', name: '丑月', jie: '小寒' },
];

function termAt(year: number, name: string): Solar {
  const table = Solar.fromYmdHms(year, 6, 1, 12, 0, 0).getLunar().getJieQiTable();
  const value = table[name];
  if (!value) throw new Error(`JieQi ${name} not found for ${year}`);
  return value;
}

function wallClockMs(solar: Solar): number {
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

function dateOnlyMs(value: string): number {
  const [year, month, day] = value
    .slice(0, 10)
    .split('-')
    .map((part) => Number(part));
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

function monthGanZhi(flowYearGan: string, branch: string): string {
  const yearGanIndex = STEMS.indexOf(flowYearGan);
  const branchIndex = BRANCHES.indexOf(branch);
  const monthIndex = (branchIndex - 2 + 12) % 12;
  const startStem = ((yearGanIndex % 5) * 2 + 2) % 10;
  return `${STEMS[(startStem + monthIndex) % 10]}${branch}`;
}

function dayunForMonth(
  dayun: BaziDaYun,
  from: string,
  to: string,
): Pick<BaziLiuYueMonth, 'dayunSegments' | 'dayunStatus' | 'reason' | 'boundaryNote'> {
  if (!dayun.available) {
    return {
      dayunSegments: [],
      dayunStatus: 'unavailable',
      reason: dayun.reason || '大运未计算，无法关联。',
      boundaryNote: null,
    };
  }
  const fromMs = dateOnlyMs(from);
  const toMs = dateOnlyMs(to);
  const overlapping = dayun.steps.filter(
    (step) => fromMs <= dateOnlyMs(step.endAt) && toMs > dateOnlyMs(step.startAt),
  );
  const segments = overlapping.map((step) => ({
    index: step.index,
    ganZhi: step.ganZhi,
    startAt: step.startAt,
    endAt: step.endAt,
  }));
  if (!segments.length) {
    return {
      dayunSegments: [],
      dayunStatus: 'outside',
      reason: '该流月不在已计算的 10 步大运日期区间内。',
      boundaryNote: null,
    };
  }
  if (segments.length > 1) {
    return {
      dayunSegments: segments,
      dayunStatus: 'partial',
      reason: null,
      boundaryNote:
        '该流月包含大运交接；现有大运区间为日期级，页面展示重叠大运，不把整个月强行归入单一步大运。',
    };
  }
  return {
    dayunSegments: segments,
    dayunStatus: 'inside',
    reason: null,
    boundaryNote: null,
  };
}

export interface CalculateLiuYueOptions {
  readonly now: Date;
  readonly liuNian: BaziLiuNian;
  readonly daYun: BaziDaYun;
}

/**
 * Flow months use the twelve Jie boundaries (not Gregorian months or lunar
 * month starts). Month stems use the five-tiger rule based on the actual flow
 * year stem. The returned range is a focused six-flow-year window (current -2/+3),
 * to keep chart.localStorage size bounded while still covering history and future.
 */
export function calculateLiuYue(options: CalculateLiuYueOptions): BaziLiuYue {
  const currentFlowYear = options.liuNian.currentActiveYear;
  const startFlowYear = currentFlowYear - RANGE_BEFORE;
  const endFlowYear = currentFlowYear + RANGE_AFTER;
  const nowMs = options.now.getTime();
  const years: BaziLiuYueYear[] = [];
  let currentMonthIndex = 0;

  for (let flowYear = startFlowYear; flowYear <= endFlowYear; flowYear += 1) {
    const flowYearGanZhi = liuNianGanZhi(flowYear);
    const flowYearGan = flowYearGanZhi[0] ?? '';
    const bounds: Solar[] = [];
    for (let index = 0; index < MONTHS.length; index += 1) {
      const item = MONTHS[index];
      if (!item) continue;
      const termYear = item.jie === '小寒' ? flowYear + 1 : flowYear;
      bounds.push(termAt(termYear, item.jie));
    }
    bounds.push(termAt(flowYear + 1, '立春'));

    const months: BaziLiuYueMonth[] = [];
    for (let index = 0; index < MONTHS.length; index += 1) {
      const item = MONTHS[index];
      const fromSolar = bounds[index];
      const toSolar = bounds[index + 1];
      if (!item || !fromSolar || !toSolar) continue;
      const from = fromSolar.toYmdHms();
      const to = toSolar.toYmdHms();
      const active = nowMs >= wallClockMs(fromSolar) && nowMs < wallClockMs(toSolar);
      if (flowYear === currentFlowYear && active) currentMonthIndex = index;
      const association = dayunForMonth(options.daYun, from, to);
      months.push({
        flowYear,
        monthIndex: index,
        monthName: item.name,
        ganZhi: monthGanZhi(flowYearGan, item.branch),
        jieName: item.jie,
        from,
        to,
        active,
        ...association,
      });
    }
    years.push({ flowYear, ganZhi: flowYearGanZhi, months });
  }

  return {
    available: true,
    currentFlowYear,
    currentMonthIndex,
    startFlowYear,
    endFlowYear,
    years,
    note: '流月以十二节的精确时刻为边界（左闭右开），月干按流年年干五虎遁推导；流年、大运、流月是不同层级，不计算流月吉凶。',
    precision:
      '节气时刻来自 lunar-typescript；流月区间精确到节气时刻；大运关联为日期级，若月内换大运只提示重叠区间，不把整月归为单一步。',
  };
}
