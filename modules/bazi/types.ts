import type { HiddenStemDetail } from './hidden-stems.js';
import type { BaziSeasonalStrength } from './seasonal-strength.js';
import type { BaziDayMasterStrength } from './daymaster-strength.js';
import type { BaziFavorableElements } from './favorable-elements.js';
import type { BaziPatternAnalysis } from './pattern-analysis.js';
import type { BaziOverallInterpretation } from './overall-interpretation.js';

export type BaziPillarKey = 'year' | 'month' | 'day' | 'hour';
export type BaziGender = 'male' | 'female' | 'unspecified';
export type BaziTimePrecision = 'minute' | 'unknown';
export type WuXingElement = '木' | '火' | '土' | '金' | '水';

export interface BaziPillar {
  readonly key: BaziPillarKey;
  readonly label: string;
  readonly gan: string;
  readonly zhi: string;
  readonly ganZhi: string;
  readonly wuXing: string;
  readonly naYin: string;
  readonly shiShenGan: string;
  readonly hiddenStems: readonly string[];
  readonly hiddenStemDetails: readonly HiddenStemDetail[];
}

export interface BaziInput {
  readonly date: string;
  readonly time?: string | null;
  readonly timeKnown?: boolean;
  readonly timezone?: string;
  readonly gender?: BaziGender;
  readonly birthplace?: string | null;
  readonly country?: string | null;
}

export interface BaziDaYunStep {
  readonly index: number;
  readonly ganZhi: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly ageLabel: string;
}

export interface BaziDaYun {
  readonly available: boolean;
  readonly reason: string | null;
  readonly direction: 'forward' | 'backward' | null;
  readonly directionBasis: string | null;
  readonly startAge: {
    readonly years: number;
    readonly months: number;
    readonly days: number;
    readonly hours: number;
  } | null;
  readonly startAt: string | null;
  readonly targetJie: {
    readonly name: string;
    readonly at: string;
  } | null;
  readonly steps: readonly BaziDaYunStep[];
  readonly precision: string;
  readonly note: string;
}

export interface BaziLiuNianYear {
  readonly year: number;
  readonly ganZhi: string;
  readonly from: string;
  readonly to: string;
  readonly active: boolean;
  readonly daYun: {
    readonly index: number;
    readonly ganZhi: string;
    readonly startAt: string;
    readonly endAt: string;
  } | null;
  readonly association: 'inside' | 'outside' | 'unavailable';
  readonly reason: string | null;
  readonly boundaryNote: string | null;
}

export interface BaziLiuNian {
  readonly available: boolean;
  readonly currentYear: number;
  readonly currentActiveYear: number;
  readonly startYear: number;
  readonly endYear: number;
  readonly years: readonly BaziLiuNianYear[];
  readonly note: string;
}

export interface BaziLiuYueMonth {
  readonly flowYear: number;
  readonly monthIndex: number;
  readonly monthName: string;
  readonly ganZhi: string;
  readonly jieName: string;
  readonly from: string;
  readonly to: string;
  readonly active: boolean;
  readonly dayunSegments: readonly {
    readonly index: number;
    readonly ganZhi: string;
    readonly startAt: string;
    readonly endAt: string;
  }[];
  readonly dayunStatus: 'inside' | 'partial' | 'outside' | 'unavailable';
  readonly reason: string | null;
  readonly boundaryNote: string | null;
}

export interface BaziLiuYueYear {
  readonly flowYear: number;
  readonly ganZhi: string;
  readonly months: readonly BaziLiuYueMonth[];
}

export interface BaziLiuYue {
  readonly available: boolean;
  readonly currentFlowYear: number;
  readonly currentMonthIndex: number;
  readonly startFlowYear: number;
  readonly endFlowYear: number;
  readonly years: readonly BaziLiuYueYear[];
  readonly note: string;
  readonly precision: string;
}

export interface BaziChart {
  readonly id: string;
  readonly schemaVersion: number;
  readonly input: {
    readonly date: string;
    readonly time: string | null;
    readonly timeKnown: boolean;
    readonly timePrecision: BaziTimePrecision;
    readonly timezone: string;
    readonly gender: BaziGender;
    readonly birthplace: string | null;
    readonly country: string | null;
    readonly calendar: 'solar';
  };
  readonly lunar: {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly monthInChinese: string;
    readonly dayInChinese: string;
  };
  readonly pillars: {
    readonly year: BaziPillar;
    readonly month: BaziPillar;
    readonly day: BaziPillar;
    readonly hour: BaziPillar | null;
  };
  readonly dayMaster: {
    readonly gan: string;
    readonly element: string;
  };
  readonly wuXing: Readonly<Record<WuXingElement, number>>;
  readonly wuXingWithHiddenStems: {
    readonly scope: string;
    readonly total: number;
    readonly counts: Readonly<Record<WuXingElement, number>>;
    readonly percent: Readonly<Record<WuXingElement, number>>;
    readonly note: string;
  };
  readonly wuXingStats: {
    readonly scope: string;
    readonly total: number;
    readonly percent: Readonly<Record<WuXingElement, number>>;
    readonly strength: 'not_judged';
    readonly note: string;
  };
  readonly daYun: BaziDaYun;
  readonly liuNian: BaziLiuNian;
  readonly liuYue: BaziLiuYue;
  readonly seasonalStrength: BaziSeasonalStrength;
  readonly dayMasterStrength: BaziDayMasterStrength;
  readonly favorableElements: BaziFavorableElements;
  readonly patternAnalysis: BaziPatternAnalysis;
  readonly overallInterpretation: BaziOverallInterpretation;
  readonly boundaries: {
    readonly prevJie: { readonly name: string; readonly at: string };
    readonly nextJie: { readonly name: string; readonly at: string };
  };
  readonly rules: {
    readonly calendar: '公历';
    readonly yearBoundary: '立春';
    readonly monthBoundary: '十二节';
    readonly dayBoundary: '子初 23:00 换日';
    readonly sect: 1;
    readonly trueSolarTime: false;
    readonly daylightSaving: 'not_supported';
    readonly lunarInput: false;
    readonly birthplaceUsed: false;
    readonly wuXingStrength: 'not_judged';
  };
  readonly warnings: readonly string[];
  readonly computedAt: string;
}

export interface BaziInterpretation {
  readonly chartId: string;
  readonly summary: string;
  readonly dimensions: readonly {
    readonly title: string;
    readonly content: string;
  }[];
  readonly advice: string;
  readonly limitations: readonly string[];
  readonly disclaimer: string;
  readonly model: {
    readonly modelId: string;
    readonly actualModel: string;
    readonly elapsedMs: number;
    readonly usage?: {
      readonly promptTokens?: number;
      readonly completionTokens?: number;
      readonly totalTokens?: number;
    };
  };
}

export interface BaziService {
  readonly available: boolean;
  readonly interpretationAvailable: boolean;
  readonly model: string | null;
  chart(input: BaziInput): BaziChart;
  getChart(id: string): BaziChart | null;
  interpret(chartId: string, question?: string): Promise<BaziInterpretation>;
}
