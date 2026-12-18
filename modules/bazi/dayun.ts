import type { JieQi, Solar } from 'lunar-typescript';
import type { BaziDaYun, BaziDaYunStep, BaziGender } from './types.js';

const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
const JIA_ZI = Array.from(
  { length: 60 },
  (_, index) => `${STEMS[index % 10]}${BRANCHES[index % 12]}`,
);

const HOURS_PER_YEAR = 4320; // 3 days = 1 year, 3 * 24 * 60
const HOURS_PER_MONTH = 360; // 6 hours = 1 month
const HOURS_PER_DAY = 12; // 12 minutes = 1 day

function epochMilliseconds(solar: Solar): number {
  return Date.UTC(
    solar.getYear(),
    solar.getMonth() - 1,
    solar.getDay(),
    solar.getHour(),
    solar.getMinute(),
    solar.getSecond(),
  );
}

function isYangYear(yearGan: string): boolean {
  const index = STEMS.indexOf(yearGan);
  return index >= 0 && index % 2 === 0;
}

function unavailable(reason: string): BaziDaYun {
  return {
    available: false,
    reason,
    direction: null,
    directionBasis: null,
    startAge: null,
    startAt: null,
    targetJie: null,
    steps: [],
    precision: '未计算',
    note: reason,
  };
}

export interface CalculateDaYunOptions {
  readonly birthSolar: Solar;
  readonly prevJie: JieQi;
  readonly nextJie: JieQi;
  readonly yearGan: string;
  readonly monthGanZhi: string;
  readonly gender: BaziGender;
  readonly timeKnown: boolean;
}

/**
 * 大运规则：阳年男/阴年女顺排，阴年男/阳年女逆排；起运使用出生时刻与
 * 目标“节”的实际时间差，按 3 天=1 年、6 小时=1 个月、12 分钟=1 天换算。
 */
export function calculateDaYun(options: CalculateDaYunOptions): BaziDaYun {
  if (!options.timeKnown) {
    return unavailable('出生时间未知，暂无法精确计算起运年龄与大运。');
  }
  if (options.gender !== 'male' && options.gender !== 'female') {
    return unavailable('性别未填写，无法确定顺排或逆排。');
  }
  const yangYear = isYangYear(options.yearGan);
  const forward =
    (yangYear && options.gender === 'male') || (!yangYear && options.gender === 'female');
  const directionBasis =
    options.gender === 'male'
      ? `${yangYear ? '阳' : '阴'}年男命，${forward ? '顺排' : '逆排'}`
      : `${yangYear ? '阳' : '阴'}年女命，${forward ? '顺排' : '逆排'}`;
  const target = forward ? options.nextJie : options.prevJie;
  const targetSolar = target.getSolar();
  const monthIndex = JIA_ZI.indexOf(options.monthGanZhi);
  if (monthIndex < 0) return unavailable('月柱干支无法识别，暂无法计算大运。');

  const diffSeconds =
    Math.abs(epochMilliseconds(targetSolar) - epochMilliseconds(options.birthSolar)) / 1000;
  const ageMinutes = diffSeconds / 60;
  let remainder = ageMinutes;
  const years = Math.floor(remainder / HOURS_PER_YEAR);
  remainder -= years * HOURS_PER_YEAR;
  const months = Math.floor(remainder / HOURS_PER_MONTH);
  remainder -= months * HOURS_PER_MONTH;
  const days = Math.floor(remainder / HOURS_PER_DAY);
  remainder -= days * HOURS_PER_DAY;
  let hours = Math.round(remainder * 2);

  let startSolar = options.birthSolar.nextYear(years).nextMonth(months).next(days);
  if (hours >= 24) {
    startSolar = startSolar.next(1);
    hours -= 24;
  }
  startSolar = startSolar.nextHour(hours);

  const steps: BaziDaYunStep[] = [];
  for (let index = 0; index < 10; index += 1) {
    const offset = forward ? index + 1 : -(index + 1);
    const ganZhi = JIA_ZI[(((monthIndex + offset) % 60) + 60) % 60] ?? '';
    const stepStart = startSolar.nextYear(index * 10);
    const endSolar = stepStart.nextYear(10).next(-1);
    steps.push({
      index: index + 1,
      ganZhi,
      startAt: stepStart.toYmd(),
      endAt: endSolar.toYmd(),
      ageLabel: `起运后第 ${index + 1} 步`,
    });
  }

  return {
    available: true,
    reason: null,
    direction: forward ? 'forward' : 'backward',
    directionBasis,
    startAge: { years, months, days, hours },
    startAt: startSolar.toYmdHms(),
    targetJie: {
      name: target.getName(),
      at: targetSolar.toYmdHms(),
    },
    steps,
    precision:
      '起运按实际时间差换算；3 天=1 年、6 小时=1 个月、12 分钟=1 天，余数按小时四舍五入；起运日期精度到小时，大运区间精度到日。',
    note: '大运干支由月柱顺/逆推，不由 AI 生成；流年/流月由独立模块计算，旺衰、喜用和真太阳时仍未实现。',
  };
}
