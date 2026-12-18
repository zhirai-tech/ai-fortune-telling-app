import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanZhExtras, cleanZhHexagrams } from '../../modules/iching/knowledge/clean.js';
import { loadDataset } from '../../modules/iching/knowledge/load.js';
import {
  validateChecksums,
  validateDataset,
  validateSourceDocuments,
} from '../../modules/iching/knowledge/validate.js';
import type { Dataset } from '../../modules/iching/knowledge/types.js';

const directory = path.resolve('data/iching/v1');
const dataset = loadDataset(directory);

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe('formal I Ching dataset', () => {
  it('passes structural, mapping, checksum and source-document checks', () => {
    const structural = validateDataset(dataset);
    const checksums = validateChecksums(directory);
    const sources = validateSourceDocuments(directory);
    expect(structural.issues).toEqual([]);
    expect(checksums.issues).toEqual([]);
    expect(sources.issues).toEqual([]);
    expect(structural.ok && checksums.ok && sources.ok).toBe(true);
  });

  it('contains the expected counts and verification states', () => {
    expect(dataset.hexagramsZh).toHaveLength(64);
    expect(dataset.hexagramsEn).toHaveLength(64);
    expect(dataset.extrasZh).toHaveLength(64);
    expect(dataset.extrasEn).toHaveLength(64);
    expect(Object.keys(dataset.trigrams)).toHaveLength(8);
    expect(dataset.names.entries).toHaveLength(64);
    expect(dataset.revisions).toHaveLength(140);
    expect(dataset.manifest.verification['zh.structure']).toBe('VERIFIED');
    expect(dataset.manifest.verification['zh.lines']).toBe('PARTIALLY_VERIFIED');
    expect(dataset.manifest.verification['en.text']).toBe('UNVERIFIED');
    expect(dataset.manifest.knownIssues.map((item) => item.code)).toContain(
      'ZH_JUDGMENT_REFERENCE_VARIANTS',
    );
  });

  it('does not retain triple-quote or 干干 artefacts in formal data files', () => {
    for (const file of [
      'hexagrams.zh.json',
      'hexagrams.en.json',
      'hexagrams.zh.extras.json',
      'hexagrams.en.extras.json',
      'trigrams.json',
      'names.json',
    ]) {
      const text = readFileSync(path.join(directory, file), 'utf8');
      expect(text, file).not.toContain("'''");
      expect(text, file).not.toContain('干干');
    }
  });

  it('has the corrected judgment openings and supplementary lines', () => {
    const byId = new Map(dataset.hexagramsZh.map((item) => [item.id, item]));
    expect(byId.get(10)?.judgment.startsWith('履虎尾')).toBe(true);
    expect(byId.get(12)?.judgment.startsWith('否之匪人')).toBe(true);
    expect(byId.get(13)?.judgment.startsWith('同人于野')).toBe(true);
    expect(byId.get(2)?.judgment).toContain('君子有攸往');
    expect(byId.get(29)?.judgment.startsWith('习坎')).toBe(true);
    expect(byId.get(1)?.useNine).toBe('用九：见群龙无首，吉。');
    expect(byId.get(2)?.useSix).toBe('用六：利永贞。');
    expect(byId.get(1)?.lines[2]).toContain('终日乾乾');
  });

  it('has commentary labels and no unlabelled placeholders', () => {
    const qian = dataset.extrasZh.find((item) => item.id === 1);
    const kun = dataset.extrasZh.find((item) => item.id === 2);
    expect(qian?.tuan.startsWith('彖曰：')).toBe(true);
    expect(qian?.xiang.startsWith('象曰：')).toBe(true);
    expect(qian?.wenyan.startsWith('文言曰：')).toBe(true);
    expect(kun?.wenyan.startsWith('文言曰：')).toBe(true);
    for (const item of dataset.extrasZh) {
      expect(item.tuan.startsWith('彖曰：')).toBe(true);
      expect(item.xiang.startsWith('象曰：')).toBe(true);
    }
  });

  it('has a complete name mapping with explicit unverified status', () => {
    expect(new Set(dataset.names.entries.map((item) => item.binary)).size).toBe(64);
    for (const entry of dataset.names.entries) {
      expect(entry.nameZh.length).toBeGreaterThan(0);
      expect(entry.namePinyin.length).toBeGreaterThan(0);
      expect(entry.nameEn.length).toBeGreaterThan(0);
      expect(entry.namePinyinStatus).toBe('UNVERIFIED');
      expect(entry.nameEnStatus).toBe('UNVERIFIED');
    }
  });

  it('has five source files with recorded SHA-256 values', () => {
    expect(dataset.sourceManifest.files).toHaveLength(5);
    for (const file of dataset.sourceManifest.files) {
      expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(file.bytes).toBeGreaterThan(0);
    }
  });

  it('is stable when cleaning already-cleaned data', () => {
    const extras = cleanZhExtras(dataset.extrasZh);
    expect(extras.data).toEqual(dataset.extrasZh);
    expect(extras.revisions).toEqual([]);
    const hexagrams = cleanZhHexagrams(dataset.hexagramsZh);
    expect(hexagrams.data).toEqual(dataset.hexagramsZh);
  });

  it('rejects a mutated binary in a test sample', () => {
    const mutated: Dataset = clone(dataset);
    mutated.hexagramsZh[0]!.binary = '000000';
    const report = validateDataset(mutated);
    expect(report.ok).toBe(false);
    expect(report.issues.some((issue) => issue.code === 'ZH_BINARY_DUPLICATE')).toBe(true);
  });

  it('rejects a duplicate ID in a test sample', () => {
    const mutated: Dataset = clone(dataset);
    mutated.hexagramsZh[1]!.id = 1;
    const report = validateDataset(mutated);
    expect(report.ok).toBe(false);
    expect(report.issues.some((issue) => issue.code === 'ZH_ID_DUPLICATE')).toBe(true);
  });

  it('rejects a missing line in a test sample', () => {
    const mutated: Dataset = clone(dataset);
    mutated.hexagramsZh[0]!.lines.pop();
    const report = validateDataset(mutated);
    expect(report.ok).toBe(false);
    expect(report.issues.some((issue) => issue.code === 'ZH_LINE_COUNT')).toBe(true);
  });
});
