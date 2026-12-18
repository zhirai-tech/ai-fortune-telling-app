import { HexagramDataError } from './errors.js';
import type { HexagramIndex, HexagramIndexEntry } from './types.js';

export interface HexagramDataRecord {
  readonly id: number;
  readonly binary: string;
  readonly name?: string;
}

export function buildHexagramIndex(records: readonly HexagramDataRecord[]): HexagramIndex {
  if (!Array.isArray(records) || records.length !== 64) {
    throw new HexagramDataError(
      'INVALID_HEXAGRAM_DATA',
      `Expected 64 hexagram records, got ${Array.isArray(records) ? records.length : 'non-array'}`,
    );
  }

  const byBinary = new Map<string, HexagramIndexEntry>();
  const byId = new Map<number, HexagramIndexEntry>();

  for (const record of records) {
    if (!Number.isInteger(record.id) || record.id < 1 || record.id > 64) {
      throw new HexagramDataError(
        'INVALID_HEXAGRAM_ID',
        `Invalid hexagram ID: ${String(record.id)}`,
        `hexagrams[id=${String(record.id)}]`,
      );
    }
    if (!/^[01]{6}$/.test(record.binary)) {
      throw new HexagramDataError(
        'INVALID_HEXAGRAM_BINARY',
        `Invalid six-bit binary: ${record.binary}`,
        `hexagrams[id=${record.id}]`,
      );
    }
    if (byBinary.has(record.binary)) {
      throw new HexagramDataError(
        'DUPLICATE_HEXAGRAM_BINARY',
        `Duplicate binary: ${record.binary}`,
        `hexagrams[id=${record.id}]`,
      );
    }
    if (byId.has(record.id)) {
      throw new HexagramDataError(
        'DUPLICATE_HEXAGRAM_ID',
        `Duplicate ID: ${record.id}`,
        `hexagrams[id=${record.id}]`,
      );
    }
    const entry: HexagramIndexEntry = Object.freeze({
      id: record.id,
      binary: record.binary,
      name: record.name,
    });
    byBinary.set(record.binary, entry);
    byId.set(record.id, entry);
  }

  return Object.freeze({ byBinary, byId });
}

/** Binary is top line → bottom line; upper trigram is the first three bits. */
export function binaryToTrigrams(binary: string): { upper: string; lower: string } {
  if (!/^[01]{6}$/.test(binary)) {
    throw new HexagramDataError('INVALID_HEXAGRAM_BINARY', `Invalid binary: ${binary}`);
  }
  return { upper: binary.slice(0, 3), lower: binary.slice(3, 6) };
}

export function lookupHexagramId(index: HexagramIndex, binary: string): number {
  const entry = index.byBinary.get(binary);
  if (!entry) {
    throw new HexagramDataError(
      'HEXAGRAM_NOT_FOUND',
      `No hexagram matches binary ${binary}`,
      `hexagrams[binary=${binary}]`,
    );
  }
  return entry.id;
}
