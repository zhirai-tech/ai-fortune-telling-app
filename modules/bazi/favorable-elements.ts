import type { BaziChart } from './types.js';
import { GAN_ELEMENT } from './hidden-stems.js';

export type FiveElement = '木' | '火' | '土' | '金' | '水';
export type ElementEffect = 'support' | 'drain' | 'spend' | 'restrain';
export type CandidateStatus = 'favorable' | 'avoid' | 'uncertain';
export type CandidateClimateRelation = 'agrees' | 'opposes' | 'neutral' | 'not-applicable';
export type ConclusionStatus = 'rule-candidates' | 'disputed' | 'insufficient';
export type FavorableConfidence = 'high' | 'medium' | 'low';

export interface FavorableCandidate {
  readonly element: FiveElement;
  readonly relation: '比劫' | '印星' | '食伤' | '财星' | '官杀';
  readonly effect: ElementEffect;
  readonly status: CandidateStatus;
  readonly reasons: readonly string[];
  readonly conflicts: readonly string[];
  readonly presence: {
    readonly count: number;
    readonly share: number;
    readonly visibleStems: readonly string[];
    readonly hiddenStems: readonly string[];
  };
  readonly seasonState: string;
  readonly climateRelation: CandidateClimateRelation;
}

export interface BaziFavorableElements {
  readonly dayMaster: {
    readonly gan: string;
    readonly element: FiveElement;
    readonly strength: string;
    readonly strengthConfidence: string;
  };
  readonly method: {
    readonly name: string;
    readonly version: string;
    readonly basis: string;
    readonly roleClarification: string;
  };
  readonly direction: 'support' | 'drain-control' | 'undetermined';
  readonly candidates: readonly FavorableCandidate[];
  readonly favorableCandidates: readonly FavorableCandidate[];
  readonly avoidCandidates: readonly FavorableCandidate[];
  readonly climateReference: {
    readonly season: string;
    readonly label: string;
    readonly preferredElement: FiveElement | null;
    readonly applied: boolean;
    readonly note: string;
  };
  readonly final: {
    readonly status: ConclusionStatus;
    readonly label: string;
    readonly useGod: null;
    readonly joyGod: null;
    readonly summary: string;
  };
  readonly conflicts: readonly string[];
  readonly missingInfo: readonly string[];
  readonly confidence: FavorableConfidence;
  readonly confidenceNote: string;
  readonly limitations: readonly string[];
}

const ELEMENTS: readonly FiveElement[] = ['木', '火', '土', '金', '水'];

const ELEMENT_GENERATES: Readonly<Record<FiveElement, FiveElement>> = {
  木: '火',
  火: '土',
  土: '金',
  金: '水',
  水: '木',
};

const ELEMENT_CONTROLS: Readonly<Record<FiveElement, FiveElement>> = {
  木: '土',
  土: '水',
  水: '火',
  火: '金',
  金: '木',
};

const CLIMATE: Readonly<
  Record<string, { readonly label: string; readonly preferredElement: FiveElement | null }>
> = {
  春: { label: '春温，寒暖相对平缓', preferredElement: null },
  夏: { label: '夏热偏燥，调候参考偏水', preferredElement: '水' },
  秋: { label: '秋凉偏燥，调候参考偏水', preferredElement: '水' },
  冬: { label: '冬寒，调候参考偏火', preferredElement: '火' },
};

function relationFor(
  dayElement: FiveElement,
  element: FiveElement,
): {
  relation: FavorableCandidate['relation'];
  effect: ElementEffect;
} {
  if (dayElement === element) return { relation: '比劫', effect: 'support' };
  if (ELEMENT_GENERATES[dayElement] === element) {
    return { relation: '食伤', effect: 'drain' };
  }
  if (ELEMENT_GENERATES[element] === dayElement) {
    return { relation: '印星', effect: 'support' };
  }
  if (ELEMENT_CONTROLS[dayElement] === element) {
    return { relation: '财星', effect: 'spend' };
  }
  return { relation: '官杀', effect: 'restrain' };
}

function climateRelation(
  element: FiveElement,
  preferred: FiveElement | null,
): CandidateClimateRelation {
  if (!preferred) return 'not-applicable';
  if (element === preferred) return 'agrees';
  const incompatible =
    (preferred === '水' && element === '火') || (preferred === '火' && element === '水');
  return incompatible ? 'opposes' : 'neutral';
}

function presenceFor(chart: BaziChart, element: FiveElement) {
  const visibleStems: string[] = [];
  const hiddenStems: string[] = [];
  for (const key of ['year', 'month', 'day', 'hour'] as const) {
    const pillar = chart.pillars[key];
    if (!pillar) continue;
    if (GAN_ELEMENT[pillar.gan] === element) {
      visibleStems.push(`${pillar.label}天干${pillar.gan}`);
    }
    for (const detail of pillar.hiddenStemDetails) {
      if (detail.element === element) {
        hiddenStems.push(`${pillar.label}${pillar.zhi}藏${detail.gan}`);
      }
    }
  }
  const count = chart.wuXingWithHiddenStems.counts[element];
  const total = chart.wuXingWithHiddenStems.total;
  const share = total > 0 ? Math.round((count / total) * 1000) / 10 : 0;
  return { count, share, visibleStems, hiddenStems };
}

/**
 * A transparent, non-numeric favorable-element rule layer.
 * It reads stage22 strength and stage21 season states; it does not recalculate
 * pillars or convert the stage22 score into a favorable-element score.
 */
export function analyzeFavorableElements(chart: BaziChart): BaziFavorableElements {
  const dayGan = chart.dayMaster.gan;
  const dayElement = chart.dayMaster.element as FiveElement;
  const strength = chart.dayMasterStrength;
  const seasonal = chart.seasonalStrength;
  const season = seasonal.season;
  const climate = CLIMATE[season] ?? {
    label: '季节气候参考不足',
    preferredElement: null,
  };
  const candidates: FavorableCandidate[] = [];
  const conflicts: string[] = [];

  for (const element of ELEMENTS) {
    const relation = relationFor(dayElement, element);
    const seasonState = seasonal.states.find((item) => item.element === element)?.state ?? '未提供';
    const presence = presenceFor(chart, element);
    const climateRel = climateRelation(element, climate.preferredElement);
    const reasons: string[] = [];
    const candidateConflicts: string[] = [];

    const effectLabel =
      relation.effect === 'support'
        ? '生扶'
        : relation.effect === 'drain'
          ? '泄耗'
          : relation.effect === 'spend'
            ? '耗身'
            : '制约';
    reasons.push(
      `日主${dayElement}与${element}为${relation.relation}（${effectLabel}）；候选方向先由日主强弱决定，不按出现次数排序。`,
    );
    if (seasonState !== '未提供') {
      reasons.push(`该五行在${seasonal.monthName}为${seasonState}。`);
    }
    if (presence.count > 0) {
      reasons.push(
        `命局已有 ${presence.count} 个该五行（天干/藏干，占 ${presence.share}%）；已有分布只用于提示冲突，不改变候选方向。`,
      );
    }
    if (presence.share >= 25) {
      candidateConflicts.push(
        `命局中${element}已较多（${presence.count} 个，占 ${presence.share}%）；需检查是否与扶抑候选方向冲突。`,
      );
    }
    if (climateRel === 'opposes') {
      candidateConflicts.push(
        `季节调候参考偏${climate.preferredElement}，而${element}与调候方向相反；本系统不将调候参考直接覆盖扶抑结论。`,
      );
    }

    if (strength.result === '偏弱') {
      reasons.push(
        relation.effect === 'support'
          ? '日主偏弱，该五行属于生扶方向，列为扶抑候选。'
          : '日主偏弱，该五行不属于生扶方向，列为需谨慎方向。',
      );
    } else if (strength.result === '偏强') {
      reasons.push(
        relation.effect !== 'support'
          ? '日主偏强，该五行属于泄耗或制约方向，列为扶抑候选。'
          : '日主偏强，该五行属于生扶方向，列为需谨慎方向。',
      );
    } else {
      reasons.push('日主为中和或暂未可靠判定，不机械套用偏强/偏弱模板。');
    }

    let status: CandidateStatus = 'uncertain';
    if (strength.result === '偏弱') {
      status = relation.effect === 'support' ? 'favorable' : 'avoid';
    } else if (strength.result === '偏强') {
      status = relation.effect === 'support' ? 'avoid' : 'favorable';
    }

    candidates.push({
      element,
      relation: relation.relation,
      effect: relation.effect,
      status,
      reasons,
      conflicts: candidateConflicts,
      presence,
      seasonState,
      climateRelation: climateRel,
    });
    conflicts.push(...candidateConflicts.map((conflict) => `${element}：${conflict}`));
  }

  const favorableCandidates = candidates.filter((candidate) => candidate.status === 'favorable');
  const avoidCandidates = candidates.filter((candidate) => candidate.status === 'avoid');
  const missingInfo: string[] = [];
  if (!chart.pillars.hour) {
    missingInfo.push('出生时间未知：时柱天干、时支藏干和时支根气未纳入候选分析。');
  }
  if (strength.result === '中和') {
    missingInfo.push('日主强弱为中和，单一扶抑方向不足以可靠确定喜用神候选。');
  }
  const hasFavorableConflict = favorableCandidates.some(
    (candidate) => candidate.conflicts.length > 0,
  );
  const direction =
    strength.result === '偏弱'
      ? 'support'
      : strength.result === '偏强'
        ? 'drain-control'
        : 'undetermined';
  const finalStatus: ConclusionStatus =
    strength.result === '中和'
      ? 'insufficient'
      : hasFavorableConflict
        ? 'disputed'
        : 'rule-candidates';
  const confidence: FavorableConfidence =
    strength.result === '中和' || !chart.pillars.hour
      ? 'low'
      : hasFavorableConflict
        ? 'medium'
        : 'high';

  return {
    dayMaster: {
      gan: dayGan,
      element: dayElement,
      strength: strength.result,
      strengthConfidence: strength.confidence,
    },
    method: {
      name: '扶抑候选分析',
      version: '1.0.0',
      basis:
        '先沿用阶段22日主强弱结果；偏弱取生扶方向，偏强取泄耗/制约方向；中和不套用模板。五行已有分布和季节调候只作为冲突提示，不直接决定候选；已有占比≥25%仅提示冲突。',
      roleClarification:
        '本模块输出的“扶抑候选”不等于最终喜神或用神；本系统没有足够可靠规则区分喜神与用神，因此不设最终喜神/用神结论。',
    },
    direction,
    candidates,
    favorableCandidates,
    avoidCandidates,
    climateReference: {
      season,
      label: climate.label,
      preferredElement: climate.preferredElement,
      applied: false,
      note: '调候参考仅按出生季节给出粗粒度寒暖方向；未使用具体日主、干支组合和寒暖燥湿细分算法，因此不覆盖扶抑候选，也不作为最终喜用神结论。',
    },
    final: {
      status: finalStatus,
      label:
        finalStatus === 'rule-candidates'
          ? '规则候选（非最终定论）'
          : finalStatus === 'disputed'
            ? '存在冲突，候选仅供参考'
            : '暂无法可靠判定',
      useGod: null,
      joyGod: null,
      summary:
        finalStatus === 'rule-candidates'
          ? '已按日主强弱给出扶抑候选方向，但需结合未实现的地支合冲、调候细分等规则复核；不宣称唯一结论。'
          : finalStatus === 'disputed'
            ? '扶抑方向存在已有分布或季节调候冲突，候选不能当作最终喜用神。'
            : '日主为中和或关键信息不足，暂不强行给出扶抑方向。',
    },
    conflicts,
    missingInfo,
    confidence,
    confidenceNote:
      '置信度描述规则完整度和候选稳定性，不是统计概率；本规则模型不是唯一公认命理标准。',
    limitations: [
      '未实现地支合冲刑害、月令司令、格局、小运、流月吉凶、真太阳时。',
      '调候只做季节级参考，未细分寒暖燥湿，不覆盖扶抑候选。',
      '喜神与用神不做强行区分，输出仅为扶抑候选。',
      '候选按日主强弱方向产生，不按五行出现次数排序。',
      '同一五行已有分布较多或季节方向相反时仅提示冲突，不自动改写候选。',
    ],
  };
}
