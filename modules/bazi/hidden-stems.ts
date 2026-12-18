export type HiddenStemRole = 'main' | 'middle' | 'residual';

export interface HiddenStemDefinition {
  readonly gan: string;
  readonly role: HiddenStemRole;
}

export const GAN_ELEMENT: Readonly<Record<string, '木' | '火' | '土' | '金' | '水'>> = {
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

export const GAN_YIN_YANG: Readonly<Record<string, '阳' | '阴'>> = {
  甲: '阳',
  乙: '阴',
  丙: '阳',
  丁: '阴',
  戊: '阳',
  己: '阴',
  庚: '阳',
  辛: '阴',
  壬: '阳',
  癸: '阴',
};

/**
 * Fixed standard hidden-stem table. Order is main / middle / residual.
 * 午 has no residual stem; 子/卯/酉 have only main.
 */
export const HIDDEN_STEMS: Readonly<Record<string, readonly HiddenStemDefinition[]>> = {
  子: [{ gan: '癸', role: 'main' }],
  丑: [
    { gan: '己', role: 'main' },
    { gan: '癸', role: 'middle' },
    { gan: '辛', role: 'residual' },
  ],
  寅: [
    { gan: '甲', role: 'main' },
    { gan: '丙', role: 'middle' },
    { gan: '戊', role: 'residual' },
  ],
  卯: [{ gan: '乙', role: 'main' }],
  辰: [
    { gan: '戊', role: 'main' },
    { gan: '乙', role: 'middle' },
    { gan: '癸', role: 'residual' },
  ],
  巳: [
    { gan: '丙', role: 'main' },
    { gan: '戊', role: 'middle' },
    { gan: '庚', role: 'residual' },
  ],
  午: [
    { gan: '丁', role: 'main' },
    { gan: '己', role: 'middle' },
  ],
  未: [
    { gan: '己', role: 'main' },
    { gan: '丁', role: 'middle' },
    { gan: '乙', role: 'residual' },
  ],
  申: [
    { gan: '庚', role: 'main' },
    { gan: '壬', role: 'middle' },
    { gan: '戊', role: 'residual' },
  ],
  酉: [{ gan: '辛', role: 'main' }],
  戌: [
    { gan: '戊', role: 'main' },
    { gan: '辛', role: 'middle' },
    { gan: '丁', role: 'residual' },
  ],
  亥: [
    { gan: '壬', role: 'main' },
    { gan: '甲', role: 'middle' },
  ],
};

export interface HiddenStemDetail {
  readonly gan: string;
  readonly role: HiddenStemRole;
  readonly element: '木' | '火' | '土' | '金' | '水';
  readonly yinYang: '阳' | '阴';
  readonly tenGod: string | null;
}

export function buildHiddenStemDetails(
  branch: string,
  tenGodByGan?: ReadonlyMap<string, string>,
): HiddenStemDetail[] {
  return (HIDDEN_STEMS[branch] ?? []).map((item) => ({
    gan: item.gan,
    role: item.role,
    element: GAN_ELEMENT[item.gan] ?? '土',
    yinYang: GAN_YIN_YANG[item.gan] ?? '阳',
    tenGod: tenGodByGan?.get(item.gan) ?? null,
  }));
}

export function hiddenStemsFor(branch: string): string[] {
  return (HIDDEN_STEMS[branch] ?? []).map((item) => item.gan);
}
