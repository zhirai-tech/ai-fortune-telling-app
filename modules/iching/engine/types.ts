export const COIN_FACES = ['back', 'front'] as const;
export type CoinFace = (typeof COIN_FACES)[number];

export type CoinThrow = readonly [CoinFace, CoinFace, CoinFace];

/** Six throws, ordered from the first (initial line) to the sixth (top line). */
export type CastInput = readonly [CoinThrow, CoinThrow, CoinThrow, CoinThrow, CoinThrow, CoinThrow];

export type LineValue = 6 | 7 | 8 | 9;
export type LinePosition = 1 | 2 | 3 | 4 | 5 | 6;
export type YinYang = 'yin' | 'yang';

export interface CastLine {
  readonly position: LinePosition;
  readonly faces: CoinThrow;
  readonly value: LineValue;
  readonly yinYang: YinYang;
  readonly changing: boolean;
}

export interface HexagramIndexEntry {
  readonly id: number;
  readonly binary: string;
  readonly name?: string;
}

export interface HexagramIndex {
  readonly byBinary: ReadonlyMap<string, HexagramIndexEntry>;
  readonly byId: ReadonlyMap<number, HexagramIndexEntry>;
}

export interface CastResult {
  readonly lines: readonly CastLine[];
  readonly values: readonly LineValue[];
  readonly primaryBinary: string;
  readonly primaryHexagramId: number;
  readonly changingLines: readonly LinePosition[];
  readonly relatingBinary: string;
  readonly relatingHexagramId: number;
  readonly normalizedInput: string;
}

export interface IChingEngine {
  cast(input: unknown): CastResult;
}

export interface RandomSource {
  nextFace(): CoinFace;
}
