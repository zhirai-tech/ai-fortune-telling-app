import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cleanZhExtras, cleanZhHexagrams } from '../modules/iching/knowledge/clean.js';
import { validateDataset } from '../modules/iching/knowledge/validate.js';
import type {
  Dataset,
  DatasetManifest,
  ExtrasRecord,
  HexagramEn,
  HexagramZh,
  NamesFile,
  Revision,
  SourceManifest,
  TrigramRecord,
} from '../modules/iching/knowledge/types.js';

const sourceArg = process.argv[2] ?? process.env.LEGACY_ICHING_SOURCE;
if (!sourceArg) {
  console.error('Usage: pnpm data:import -- <legacy api/src directory>');
  console.error('The source directory is read-only; this script never writes to it.');
  process.exit(1);
}

const sourceRoot = path.resolve(sourceArg);
const outDir = path.resolve('data/iching/v1');
const sourceFiles = [
  'iching64.zh.json',
  'iching64.en.json',
  'iching64.zh.extras.json',
  'iching64.en.extras.json',
  'iching_trigrams.zh.json',
] as const;

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T;
}

function writeJson(file: string, value: unknown): void {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function sha256File(file: string): { sha256: string; bytes: number } {
  const buffer = readFileSync(file);
  return {
    sha256: createHash('sha256').update(buffer).digest('hex'),
    bytes: buffer.length,
  };
}

function fileHash(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

if (!existsSync(sourceRoot)) {
  throw new Error(`Source directory does not exist: ${sourceRoot}`);
}

const sourceHashes = sourceFiles.map((file) => {
  const full = path.join(sourceRoot, file);
  const hash = sha256File(full);
  return { file, sha256: hash.sha256, bytes: hash.bytes };
});

const sourceManifest: SourceManifest = {
  datasetVersion: '1.0.0',
  sourceRoot,
  files: sourceHashes,
  references: {
    'qiuqian-skill':
      'https://github.com/Kenn-W/qiuqian-skill @ d527d87d9a3c3e5720475796f7e9784010a322db; MIT; data source note: ctext.org/book-of-changes/',
    'iching-divination':
      'https://github.com/wenyili/iching @ a3c38432561abc1e2aa6325da563ca8c3ff07ffd; MIT; candidate name/pinyin reference only; text mapping rejected',
    ctext: 'https://ctext.org/book-of-changes/ (reference noted by qiuqian-skill)',
  },
};

const existingSourceManifestPath = path.join(outDir, 'source-manifest.json');
if (existsSync(existingSourceManifestPath)) {
  const previous = readJson<SourceManifest>(existingSourceManifestPath);
  const previousByFile = new Map(previous.files.map((item) => [item.file, item.sha256]));
  for (const item of sourceHashes) {
    if (previousByFile.get(item.file) !== item.sha256) {
      throw new Error(`Source hash changed for ${item.file}; refusing to overwrite migrated data.`);
    }
  }
}

const zhSource = readJson<HexagramZh[]>(path.join(sourceRoot, 'iching64.zh.json'));
const enSource = readJson<HexagramEn[]>(path.join(sourceRoot, 'iching64.en.json'));
const zhExtrasSource = readJson<ExtrasRecord[]>(path.join(sourceRoot, 'iching64.zh.extras.json'));
const enExtrasSource = readJson<ExtrasRecord[]>(path.join(sourceRoot, 'iching64.en.extras.json'));
const trigrams = readJson<Record<string, TrigramRecord>>(
  path.join(sourceRoot, 'iching_trigrams.zh.json'),
);

const namesPath = path.join(outDir, 'names.json');
if (!existsSync(namesPath)) {
  throw new Error(
    'names.json is missing. It is a curated name mapping and must be reviewed before import.',
  );
}
const names = readJson<NamesFile>(namesPath);
if (names.entries.length !== 64) {
  throw new Error(`names.json must contain 64 entries, got ${names.entries.length}`);
}

const zhClean = cleanZhHexagrams(zhSource);
const extrasClean = cleanZhExtras(zhExtrasSource);
const revisions: Revision[] = [...zhClean.revisions, ...extrasClean.revisions].sort((a, b) =>
  a.id.localeCompare(b.id),
);

const knownIssues: DatasetManifest['knownIssues'] = [
  {
    code: 'ZH_JUDGMENT_REFERENCE_VARIANTS',
    field: 'hexagramsZh.judgment',
    description:
      'Four judgment texts differ from the qiuqian candidate reference: three references omit the opening phrase for 履/否/同人, and the 巽 wording differs by 有. The legacy wording is retained where the reference is incomplete or likely wrong.',
    status: 'UNVERIFIED',
  },
  {
    code: 'ZH_LINES_VARIANTS',
    field: 'hexagramsZh.lines',
    description:
      '24 line texts differ from the qiuqian candidate reference after normalization (variant characters or uncertain readings). They are preserved and marked UNVERIFIED rather than silently rewritten.',
    status: 'UNVERIFIED',
  },
  {
    code: 'ZH_EXTRAS_BODY_UNVERIFIED',
    field: 'extrasZh.tuan/xiang/wenyan',
    description:
      'Commentary labels and the Qian 干干 correction are verified; the full commentary body has not been independently proofread against a print edition.',
    status: 'UNVERIFIED',
  },
  {
    code: 'EN_TRANSLATION_PROVENANCE',
    field: 'hexagramsEn',
    description:
      'The English text is retained from the legacy backup, but its translation provenance and redistribution licence are not established. It must not be presented as an authoritative translation.',
    status: 'UNVERIFIED',
  },
  {
    code: 'NAMES_EN_CANDIDATE',
    field: 'names.entries.nameEn',
    description:
      'English names are candidate labels from iching-divination; they are not authoritative translations.',
    status: 'UNVERIFIED',
  },
  {
    code: 'JUDGMENT_57_REFERENCE_VARIANT',
    field: 'hexagramsZh[id=57].judgment',
    description:
      'The legacy 巽 judgment includes 有; the qiuqian candidate reference omits it. The legacy wording is retained and marked UNVERIFIED.',
    status: 'UNVERIFIED',
  },
  {
    code: 'QIAN_WENYAN_OTHER_GAN',
    field: 'extrasZh[id=1].wenyan',
    description:
      'Only the confirmed 乾乾 phrase was corrected. Other 干 characters in the Qian Wenyan are preserved and remain subject to editorial review.',
    status: 'UNVERIFIED',
  },
];

const manifest: DatasetManifest = {
  datasetId: 'iching-v1',
  version: '1.0.0',
  generatedBy: 'scripts/import-iching-data.ts',
  counts: {
    hexagramsZh: zhClean.data.length,
    hexagramsEn: enSource.length,
    extrasZh: extrasClean.data.length,
    extrasEn: enExtrasSource.length,
    trigrams: Object.keys(trigrams).length,
    names: names.entries.length,
    revisions: revisions.length,
  },
  verification: {
    'zh.structure': 'VERIFIED',
    'zh.judgment': 'PARTIALLY_VERIFIED',
    'zh.lines': 'PARTIALLY_VERIFIED',
    'zh.extras': 'PARTIALLY_VERIFIED',
    'zh.useNine': 'VERIFIED',
    'zh.useSix': 'VERIFIED',
    'en.structure': 'VERIFIED',
    'en.text': 'UNVERIFIED',
    trigrams: 'VERIFIED',
    names: 'UNVERIFIED',
  },
  knownIssues,
  sourceManifest: 'source-manifest.json',
  revisions: 'REVISIONS.json',
};

const dataset: Dataset = {
  hexagramsZh: zhClean.data,
  hexagramsEn: enSource,
  extrasZh: extrasClean.data,
  extrasEn: enExtrasSource,
  trigrams,
  names,
  manifest,
  revisions,
  sourceManifest,
};

const preliminary = validateDataset(dataset);
if (!preliminary.ok) {
  console.error('Dataset validation failed before writing:');
  console.error(JSON.stringify(preliminary.issues, null, 2));
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeJson(path.join(outDir, 'hexagrams.zh.json'), dataset.hexagramsZh);
writeJson(path.join(outDir, 'hexagrams.en.json'), dataset.hexagramsEn);
writeJson(path.join(outDir, 'hexagrams.zh.extras.json'), dataset.extrasZh);
writeJson(path.join(outDir, 'hexagrams.en.extras.json'), dataset.extrasEn);
writeJson(path.join(outDir, 'trigrams.json'), dataset.trigrams);
writeJson(path.join(outDir, 'REVISIONS.json'), revisions);
writeJson(path.join(outDir, 'source-manifest.json'), sourceManifest);
writeJson(path.join(outDir, 'manifest.json'), manifest);

const revisionRows = revisions
  .map((item) => `| \`${item.id}\` | ${item.status} | ${item.reason.replaceAll('|', '\\|')} |`)
  .join('\n');
const diffReport = `# Data diff report

This report is generated by \`scripts/import-iching-data.ts\`. The full before/after values are in \`REVISIONS.json\`.

## Source hashes

${sourceManifest.files.map((file) => `- ${file.file}: ${file.sha256} (${file.bytes} bytes)`).join('\n')}

## Actual changes

- Chinese hexagram records: ${revisions.filter((item) => item.sourceFile === 'iching64.zh.json').length} revisions.
- Chinese commentary records: ${revisions.filter((item) => item.sourceFile === 'iching64.zh.extras.json').length} revisions.
- English records: unchanged from source.
- Trigrams: unchanged from source.
- Names: curated candidate mapping, not rewritten by this import.

| Revision | Status | Reason |
| --- | --- | --- |
${revisionRows}

## Known issues

${knownIssues.map((item) => `- ${item.code} (${item.status}): ${item.description}`).join('\n')}

## Repeatability

The script is deterministic: JSON has 2-space indentation, revisions are sorted by stable ID, and no timestamps are embedded. Running it again with the same source hashes produces identical data files and checksums.
`;
writeFileSync(path.join(outDir, 'DIFF-REPORT.md'), diffReport, 'utf8');

const checksumFiles = [
  'hexagrams.zh.json',
  'hexagrams.en.json',
  'hexagrams.zh.extras.json',
  'hexagrams.en.extras.json',
  'trigrams.json',
  'names.json',
  'REVISIONS.json',
  'source-manifest.json',
  'manifest.json',
  'DIFF-REPORT.md',
  'SOURCE.md',
];
const checksums = checksumFiles
  .map((file) => `${fileHash(path.join(outDir, file))}  ${file}`)
  .join('\n');
writeFileSync(path.join(outDir, 'CHECKSUMS.sha256'), `${checksums}\n`, 'utf8');

console.log(
  JSON.stringify(
    {
      status: 'ok',
      sourceRoot,
      outDir,
      revisions: revisions.length,
      counts: manifest.counts,
      verification: manifest.verification,
    },
    null,
    2,
  ),
);
