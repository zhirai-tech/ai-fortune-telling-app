import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export interface LegacyResult {
  primaryBinary: string;
  relateBinary: string;
  changingLines: number[];
  primaryLinesBottomToTop: number[];
  relatingLinesBottomToTop: number[];
}

export interface LegacyEngine {
  computeHexagramsFromCoins(values: number[]): LegacyResult;
}

const defaultPath = 'E:/archive/yijing_dataset_2026-10-25/api/src/iching.js';

export async function loadLegacyEngine(): Promise<LegacyEngine | null> {
  const path = process.env.LEGACY_ICHING_JS ?? defaultPath;
  if (!existsSync(path)) return null;
  const module = (await import(pathToFileURL(path).href)) as unknown as {
    computeHexagramsFromCoins?: (values: number[]) => LegacyResult;
  };
  if (typeof module.computeHexagramsFromCoins !== 'function') return null;
  return {
    computeHexagramsFromCoins: module.computeHexagramsFromCoins,
  };
}
