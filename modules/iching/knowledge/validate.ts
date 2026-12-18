import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import type { Dataset, DatasetManifest, NameRecord, Revision } from './types.js';

export interface ValidationIssue {
  code: string;
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationReport {
  ok: boolean;
  issues: ValidationIssue[];
  counts: Record<string, number>;
}

const VALID_STATUSES = new Set(['VERIFIED', 'PARTIALLY_VERIFIED', 'UNVERIFIED', 'REJECTED']);

function issue(
  issues: ValidationIssue[],
  code: string,
  pathValue: string,
  message: string,
  severity: 'error' | 'warning' = 'error',
): void {
  issues.push({ code, path: pathValue, message, severity });
}

function binaryToTrigrams(binary: string): { upper: string; lower: string } {
  return { upper: binary.slice(0, 3), lower: binary.slice(3, 6) };
}

export function validateDataset(dataset: Dataset): ValidationReport {
  const issues: ValidationIssue[] = [];
  const counts: Record<string, number> = {
    hexagramsZh: dataset.hexagramsZh.length,
    hexagramsEn: dataset.hexagramsEn.length,
    extrasZh: dataset.extrasZh.length,
    extrasEn: dataset.extrasEn.length,
    trigrams: Object.keys(dataset.trigrams).length,
    names: dataset.names.entries.length,
    revisions: dataset.revisions.length,
  };

  const trigramKeys = new Set(Object.keys(dataset.trigrams));
  const zhIds = new Set<number>();
  const zhBinaries = new Set<string>();

  if (dataset.trigrams && trigramKeys.size !== 8) {
    issue(issues, 'TRIGRAM_COUNT', 'trigrams', `Expected 8 trigrams, got ${trigramKeys.size}`);
  }
  for (const [binary, trigram] of Object.entries(dataset.trigrams ?? {})) {
    if (!/^[01]{3}$/.test(binary)) {
      issue(issues, 'TRIGRAM_BINARY', `trigrams.${binary}`, 'Trigram key must be three bits');
    }
    if (!trigram.name || !trigram.nature || !Array.isArray(trigram.keywords)) {
      issue(
        issues,
        'TRIGRAM_FIELDS',
        `trigrams.${binary}`,
        'Trigram is missing name/nature/keywords',
      );
    }
  }

  if (dataset.hexagramsZh.length !== 64) {
    issue(issues, 'ZH_COUNT', 'hexagramsZh', `Expected 64, got ${dataset.hexagramsZh.length}`);
  }
  for (const hex of dataset.hexagramsZh) {
    const at = `hexagramsZh[id=${hex.id}]`;
    if (!Number.isInteger(hex.id) || hex.id < 1 || hex.id > 64) {
      issue(issues, 'ZH_ID_RANGE', at, 'ID must be an integer 1..64');
    }
    if (zhIds.has(hex.id)) issue(issues, 'ZH_ID_DUPLICATE', at, 'Duplicate ID');
    zhIds.add(hex.id);
    if (!/^[01]{6}$/.test(hex.binary)) {
      issue(issues, 'ZH_BINARY_FORMAT', at, 'Binary must be six bits');
    }
    if (zhBinaries.has(hex.binary)) issue(issues, 'ZH_BINARY_DUPLICATE', at, 'Duplicate binary');
    zhBinaries.add(hex.binary);
    const { upper, lower } = binaryToTrigrams(hex.binary);
    if (!trigramKeys.has(upper) || !trigramKeys.has(lower)) {
      issue(issues, 'ZH_TRIGRAM_MAPPING', at, `Binary ${hex.binary} maps to unknown trigrams`);
    }
    if (!hex.name || !hex.judgment) {
      issue(issues, 'ZH_REQUIRED', at, 'Name and judgment are required');
    }
    if (hex.lines.length !== 6) {
      issue(issues, 'ZH_LINE_COUNT', at, `Expected 6 lines, got ${hex.lines.length}`);
    }
    const labels = ['初', '二', '三', '四', '五', '上'];
    hex.lines.forEach((line, index) => {
      if (!line.trim()) issue(issues, 'ZH_LINE_EMPTY', `${at}.lines[${index}]`, 'Empty line');
      if (!line.includes(labels[index] ?? '')) {
        issue(
          issues,
          'ZH_LINE_ORDER',
          `${at}.lines[${index}]`,
          `Line does not contain position ${labels[index]}`,
        );
      }
      if (line.startsWith("'''")) {
        issue(
          issues,
          'ZH_TRIPLE_QUOTE',
          `${at}.lines[${index}]`,
          'Uncleaned triple-quote placeholder',
        );
      }
    });
    if (hex.judgment.startsWith("'''")) {
      issue(issues, 'ZH_TRIPLE_QUOTE', `${at}.judgment`, 'Uncleaned triple-quote placeholder');
    }
  }
  if (zhIds.size !== 64) issue(issues, 'ZH_ID_SET', 'hexagramsZh', `Unique IDs: ${zhIds.size}`);
  if (zhBinaries.size !== 64)
    issue(issues, 'ZH_BINARY_SET', 'hexagramsZh', `Unique binaries: ${zhBinaries.size}`);

  for (const id of [1, 2]) {
    const hex = dataset.hexagramsZh.find((item) => item.id === id);
    if (!hex) continue;
    if (id === 1 && (!hex.useNine || !hex.useNine.startsWith('用九'))) {
      issue(issues, 'USE_NINE', `hexagramsZh[id=1].useNine`, 'Qian must include 用九');
    }
    if (id === 2 && (!hex.useSix || !hex.useSix.startsWith('用六'))) {
      issue(issues, 'USE_SIX', `hexagramsZh[id=2].useSix`, 'Kun must include 用六');
    }
  }
  const withUseNine = dataset.hexagramsZh.filter((item) => item.useNine).length;
  const withUseSix = dataset.hexagramsZh.filter((item) => item.useSix).length;
  if (withUseNine !== 1 || withUseSix !== 1) {
    issue(
      issues,
      'USE_SUPPLEMENTARY_COUNT',
      'hexagramsZh',
      `Expected one useNine and one useSix, got ${withUseNine}/${withUseSix}`,
    );
  }

  const enIds = new Set<number>();
  const enBinaries = new Set<string>();
  if (dataset.hexagramsEn.length !== 64) {
    issue(issues, 'EN_COUNT', 'hexagramsEn', `Expected 64, got ${dataset.hexagramsEn.length}`);
  }
  for (const hex of dataset.hexagramsEn) {
    const at = `hexagramsEn[id=${hex.id}]`;
    enIds.add(hex.id);
    enBinaries.add(hex.binary);
    if (hex.lines.length !== 6)
      issue(issues, 'EN_LINE_COUNT', at, `Expected 6 lines, got ${hex.lines.length}`);
    if (!/^[01]{6}$/.test(hex.binary))
      issue(issues, 'EN_BINARY_FORMAT', at, 'Binary must be six bits');
  }
  if (enBinaries.size !== 64)
    issue(issues, 'EN_BINARY_SET', 'hexagramsEn', `Unique binaries: ${enBinaries.size}`);
  if (enIds.size !== 64) issue(issues, 'EN_ID_SET', 'hexagramsEn', `Unique IDs: ${enIds.size}`);
  for (const binary of zhBinaries) {
    if (!enBinaries.has(binary))
      issue(issues, 'EN_ZH_BINARY_MISMATCH', 'hexagramsEn', `Missing binary ${binary}`);
  }

  for (const extras of dataset.extrasZh) {
    const at = `extrasZh[id=${extras.id}]`;
    if (!extras.tuan || !extras.xiang)
      issue(issues, 'EXTRAS_ZH_REQUIRED', at, 'Tuan and Xiang are required');
    for (const field of ['tuan', 'xiang', 'wenyan'] as const) {
      if (extras[field].startsWith("'''"))
        issue(
          issues,
          'EXTRAS_TRIPLE_QUOTE',
          `${at}.${field}`,
          'Uncleaned triple-quote placeholder',
        );
    }
  }
  for (const extras of dataset.extrasEn) {
    const at = `extrasEn[id=${extras.id}]`;
    if (extras.xiang === '') issue(issues, 'EXTRAS_EN_XIANG', at, 'English Xiang is empty');
    for (const field of ['tuan', 'xiang', 'wenyan'] as const) {
      if (extras[field].startsWith("'''"))
        issue(
          issues,
          'EXTRAS_EN_TRIPLE_QUOTE',
          `${at}.${field}`,
          'Uncleaned triple-quote placeholder',
        );
    }
  }
  if (dataset.extrasZh.length !== 64) issue(issues, 'EXTRAS_ZH_COUNT', 'extrasZh', 'Expected 64');
  if (dataset.extrasEn.length !== 64) issue(issues, 'EXTRAS_EN_COUNT', 'extrasEn', 'Expected 64');

  if (dataset.names.entries.length !== 64) {
    issue(
      issues,
      'NAMES_COUNT',
      'names.entries',
      `Expected 64, got ${dataset.names.entries.length}`,
    );
  }
  for (const entry of dataset.names.entries) {
    const at = `names[binary=${entry.binary}]`;
    if (!zhBinaries.has(entry.binary))
      issue(issues, 'NAMES_BINARY', at, 'Name entry has no matching hexagram binary');
    if (!entry.nameZh || !entry.nameShort || !entry.namePinyin || !entry.nameEn) {
      issue(issues, 'NAMES_FIELDS', at, 'Name entry is missing a required field');
    }
    if (!VALID_STATUSES.has(entry.namePinyinStatus) || !VALID_STATUSES.has(entry.nameEnStatus)) {
      issue(issues, 'NAMES_STATUS', at, 'Invalid name verification status');
    }
  }

  for (const revision of dataset.revisions) {
    if (!revision.id || !revision.sourceFile || !revision.fieldPath) {
      issue(issues, 'REVISION_FIELDS', 'revisions', 'Revision is missing id/source/path');
    }
    if (!VALID_STATUSES.has(revision.status)) {
      issue(issues, 'REVISION_STATUS', `revisions.${revision.id}`, 'Invalid revision status');
    }
  }

  const manifestErrors = validateManifest(dataset.manifest);
  issues.push(...manifestErrors);

  return {
    ok: issues.every((item) => item.severity !== 'error'),
    issues,
    counts,
  };
}

export function validateManifest(manifest: DatasetManifest): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!manifest.datasetId || !manifest.version) {
    issue(issues, 'MANIFEST_ID', 'manifest', 'datasetId and version are required');
  }
  for (const [key, status] of Object.entries(manifest.verification ?? {})) {
    if (!VALID_STATUSES.has(status as string)) {
      issue(
        issues,
        'MANIFEST_STATUS',
        `manifest.verification.${key}`,
        'Invalid verification status',
      );
    }
  }
  if (!Array.isArray(manifest.knownIssues)) {
    issue(issues, 'MANIFEST_ISSUES', 'manifest.knownIssues', 'knownIssues must be an array');
  }
  return issues;
}

export function validateChecksums(directory: string): ValidationReport {
  const issues: ValidationIssue[] = [];
  const checksumPath = path.join(directory, 'CHECKSUMS.sha256');
  if (!existsSync(checksumPath)) {
    issue(issues, 'CHECKSUMS_MISSING', 'CHECKSUMS.sha256', 'Checksum file is missing');
    return { ok: false, issues, counts: { files: 0 } };
  }
  const lines = readFileSync(checksumPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let files = 0;
  for (const line of lines) {
    const match = /^([a-f0-9]{64})\s{2}(.+)$/.exec(line);
    if (!match) {
      issue(issues, 'CHECKSUMS_FORMAT', 'CHECKSUMS.sha256', `Invalid line: ${line}`);
      continue;
    }
    const [, expected, relative] = match;
    if (!relative) continue;
    const file = path.join(directory, relative);
    if (!existsSync(file)) {
      issue(issues, 'CHECKSUMS_FILE_MISSING', relative, 'File listed in checksums is missing');
      continue;
    }
    const actual = createHash('sha256').update(readFileSync(file)).digest('hex');
    files += 1;
    if (actual !== expected) {
      issue(issues, 'CHECKSUMS_MISMATCH', relative, `Expected ${expected}, got ${actual}`);
    }
  }
  return { ok: issues.every((item) => item.severity !== 'error'), issues, counts: { files } };
}

export function validateSourceDocuments(directory: string): ValidationReport {
  const issues: ValidationIssue[] = [];
  const sourcePath = path.join(directory, 'SOURCE.md');
  const source = existsSync(sourcePath) ? readFileSync(sourcePath, 'utf8') : '';
  if (!source) issue(issues, 'SOURCE_MISSING', 'SOURCE.md', 'Source document is missing');
  for (const required of [
    'hexagrams.zh.json',
    'hexagrams.en.json',
    'hexagrams.zh.extras.json',
    'hexagrams.en.extras.json',
    'trigrams.json',
    'names.json',
  ]) {
    if (!source.includes(required))
      issue(issues, 'SOURCE_FILE_MISSING', 'SOURCE.md', `Does not document ${required}`);
  }
  for (const required of [
    'REVISIONS.json',
    'manifest.json',
    'source-manifest.json',
    'CHECKSUMS.sha256',
  ]) {
    if (!existsSync(path.join(directory, required))) {
      issue(issues, 'ARTIFACT_MISSING', required, 'Required migration artifact is missing');
    }
  }
  return {
    ok: issues.every((item) => item.severity !== 'error'),
    issues,
    counts: { documentedFiles: 6 },
  };
}

export function isNameRecord(value: unknown): value is NameRecord {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<NameRecord>;
  return (
    typeof item.binary === 'string' &&
    typeof item.nameZh === 'string' &&
    typeof item.nameShort === 'string'
  );
}

export function isRevision(value: unknown): value is Revision {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<Revision>;
  return (
    typeof item.id === 'string' &&
    typeof item.sourceFile === 'string' &&
    typeof item.fieldPath === 'string'
  );
}
