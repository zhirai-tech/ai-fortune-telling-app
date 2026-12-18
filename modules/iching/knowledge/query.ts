import { loadDataset } from './load.js';
import {
  AmbiguousHexagramNameError,
  KnowledgeDataError,
  KnowledgeQueryError,
} from './query-errors.js';
import type {
  HexagramKnowledge,
  HexagramTexts,
  IChingKnowledgeService,
  KnowledgeContentType,
  KnowledgeLanguage,
  KnowledgeSource,
  KnowledgeText,
  NameCandidate,
} from './query-types.js';
import type { Dataset, Revision, VerificationStatus } from './types.js';

interface NameEntry {
  readonly id: number;
  readonly nameZh: string;
  readonly nameShort: string;
  readonly namePinyin: string;
  readonly nameEn: string;
}

interface SourceCatalog {
  readonly legacyZh: KnowledgeSource;
  readonly legacyEn: KnowledgeSource;
  readonly legacyExtrasZh: KnowledgeSource;
  readonly legacyExtrasEn: KnowledgeSource;
  readonly qiuqian: KnowledgeSource;
  readonly ctext: KnowledgeSource;
  readonly ichingDivination: KnowledgeSource;
}

function normalizeName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

function binaryTrigrams(binary: string): { upper: string; lower: string } {
  return { upper: binary.slice(0, 3), lower: binary.slice(3, 6) };
}

function assertHexagramId(id: number): void {
  if (!Number.isInteger(id) || id < 1) {
    throw new KnowledgeQueryError(
      'INVALID_HEXAGRAM_ID',
      `Hexagram ID must be a positive integer, got ${String(id)}`,
      400,
    );
  }
}

function assertLinePosition(position: number): void {
  if (!Number.isInteger(position) || position < 1 || position > 6) {
    throw new KnowledgeQueryError(
      'INVALID_LINE_POSITION',
      `Line position must be an integer 1..6, got ${String(position)}`,
      400,
    );
  }
}

function assertLanguage(language: string): asserts language is KnowledgeLanguage {
  if (language !== 'zh' && language !== 'en') {
    throw new KnowledgeQueryError(
      'INVALID_LANGUAGE',
      `Language must be zh or en, got ${language}`,
      400,
    );
  }
}

function isPresent(text: string | null | undefined): text is string {
  return typeof text === 'string' && text.length > 0;
}

export function createKnowledgeService(dataset: Dataset = loadDataset()): IChingKnowledgeService {
  if (!Array.isArray(dataset.hexagramsZh) || dataset.hexagramsZh.length !== 64) {
    throw new KnowledgeDataError('The formal dataset must contain 64 Chinese hexagrams');
  }
  if (!Array.isArray(dataset.hexagramsEn) || dataset.hexagramsEn.length !== 64) {
    throw new KnowledgeDataError('The formal dataset must contain 64 English hexagrams');
  }
  if (!Array.isArray(dataset.extrasZh) || dataset.extrasZh.length !== 64) {
    throw new KnowledgeDataError('The formal dataset must contain 64 Chinese commentary records');
  }
  if (!Array.isArray(dataset.extrasEn) || dataset.extrasEn.length !== 64) {
    throw new KnowledgeDataError('The formal dataset must contain 64 English commentary records');
  }

  const zhById = new Map(dataset.hexagramsZh.map((record) => [record.id, record]));
  const enById = new Map(dataset.hexagramsEn.map((record) => [record.id, record]));
  const extrasZhById = new Map(dataset.extrasZh.map((record) => [record.id, record]));
  const extrasEnById = new Map(dataset.extrasEn.map((record) => [record.id, record]));
  const zhByBinary = new Map(dataset.hexagramsZh.map((record) => [record.binary, record]));
  const datasetVersion = dataset.manifest.version;

  for (const record of dataset.hexagramsZh) {
    if (!Array.isArray(record.lines) || record.lines.length !== 6) {
      throw new KnowledgeDataError(`Hexagram ${record.id} does not contain six lines`);
    }
    if (!enById.has(record.id)) {
      throw new KnowledgeDataError(`Missing English record for hexagram ${record.id}`);
    }
    if (!extrasZhById.has(record.id)) {
      throw new KnowledgeDataError(`Missing Chinese commentary for hexagram ${record.id}`);
    }
    if (!extrasEnById.has(record.id)) {
      throw new KnowledgeDataError(`Missing English commentary for hexagram ${record.id}`);
    }
  }

  const sourceFile = (name: string): KnowledgeSource => {
    const file = dataset.sourceManifest.files.find((item) => item.file === name);
    return {
      id: `legacy:${name}`,
      label: `Legacy backup: ${name}`,
      reference: `sealed legacy backup, SHA-256 ${file?.sha256 ?? 'not recorded'}`,
      license: 'unknown',
    };
  };

  const catalog: SourceCatalog = {
    legacyZh: sourceFile('iching64.zh.json'),
    legacyEn: sourceFile('iching64.en.json'),
    legacyExtrasZh: sourceFile('iching64.zh.extras.json'),
    legacyExtrasEn: sourceFile('iching64.en.extras.json'),
    qiuqian: {
      id: 'qiuqian-skill',
      label: 'qiuqian-skill reference data',
      reference:
        'https://github.com/Kenn-W/qiuqian-skill @ d527d87d9a3c3e5720475796f7e9784010a322db; source note ctext.org',
      license: 'MIT',
    },
    ctext: {
      id: 'ctext',
      label: 'Chinese Text Project reference',
      reference: 'https://ctext.org/book-of-changes/',
      license: 'public-domain classical text reference',
    },
    ichingDivination: {
      id: 'iching-divination',
      label: 'iching-divination candidate names',
      reference:
        'https://github.com/wenyili/iching @ a3c38432561abc1e2aa6325da563ca8c3ff07ffd; text mapping rejected; names/pinyin candidate only',
      license: 'MIT',
    },
  };

  const status = (key: string): VerificationStatus =>
    dataset.manifest.verification[key] ?? 'UNVERIFIED';

  const revisionsFor = (sourceName: string, fieldPath: string): readonly Revision[] =>
    Object.freeze(
      dataset.revisions
        .filter(
          (revision) => revision.sourceFile === sourceName && revision.fieldPath === fieldPath,
        )
        .map((revision) => ({ ...revision })),
    );

  const zhSources = Object.freeze([catalog.legacyZh, catalog.qiuqian, catalog.ctext]);
  const extrasSources = Object.freeze([catalog.legacyExtrasZh, catalog.ctext]);
  const useSources = Object.freeze([catalog.qiuqian, catalog.ctext]);
  const enSources = Object.freeze([catalog.legacyEn]);
  const enExtrasSources = Object.freeze([catalog.legacyExtrasEn]);

  const makeText = (
    record: {
      hexagramId: number;
      hexagramName: string;
    },
    language: KnowledgeLanguage,
    contentType: KnowledgeContentType,
    position: number | null,
    text: string | null,
    verificationStatus: VerificationStatus,
    sources: readonly KnowledgeSource[],
    sourceName?: string,
    fieldPath?: string,
  ): KnowledgeText => {
    const available = isPresent(text);
    return Object.freeze({
      datasetVersion,
      hexagramId: record.hexagramId,
      hexagramName: record.hexagramName,
      language,
      contentType,
      position,
      available,
      text: available ? text : null,
      verificationStatus,
      sources,
      revisionInfo:
        sourceName && fieldPath ? revisionsFor(sourceName, fieldPath) : Object.freeze([]),
    });
  };

  const buildHexagram = (id: number): HexagramKnowledge => {
    const zh = zhById.get(id);
    const en = enById.get(id);
    const extrasZh = extrasZhById.get(id);
    const extrasEn = extrasEnById.get(id);
    if (!zh || !en || !extrasZh || !extrasEn) {
      throw new KnowledgeQueryError(
        'HEXAGRAM_NOT_FOUND',
        `Hexagram ${id} was not found in the formal dataset`,
        404,
      );
    }

    const record = { hexagramId: zh.id, hexagramName: zh.name };
    const { upper, lower } = binaryTrigrams(zh.binary);

    const judgment = makeText(
      record,
      'zh',
      'judgment',
      null,
      zh.judgment,
      status('zh.judgment'),
      zhSources,
      'iching64.zh.json',
      `[id=${id}].judgment`,
    );
    const lines = Object.freeze(
      zh.lines.map((text, index) =>
        makeText(
          record,
          'zh',
          'line',
          index + 1,
          text,
          status('zh.lines'),
          zhSources,
          'iching64.zh.json',
          `[id=${id}].lines[${index}]`,
        ),
      ),
    );
    const tuan = makeText(
      record,
      'zh',
      'tuan',
      null,
      extrasZh.tuan,
      status('zh.extras'),
      extrasSources,
      'iching64.zh.extras.json',
      `[id=${id}].tuan`,
    );
    const xiang = makeText(
      record,
      'zh',
      'xiang',
      null,
      extrasZh.xiang,
      status('zh.extras'),
      extrasSources,
      'iching64.zh.extras.json',
      `[id=${id}].xiang`,
    );
    const wenyan = makeText(
      record,
      'zh',
      'wenyan',
      null,
      extrasZh.wenyan,
      status('zh.extras'),
      extrasSources,
      'iching64.zh.extras.json',
      `[id=${id}].wenyan`,
    );

    const useNine = zh.useNine
      ? makeText(
          record,
          'zh',
          'useNine',
          null,
          zh.useNine,
          status('zh.useNine'),
          useSources,
          'iching64.zh.json',
          `[id=${id}].useNine`,
        )
      : null;
    const useSix = zh.useSix
      ? makeText(
          record,
          'zh',
          'useSix',
          null,
          zh.useSix,
          status('zh.useSix'),
          useSources,
          'iching64.zh.json',
          `[id=${id}].useSix`,
        )
      : null;

    const enJudgment = makeText(
      record,
      'en',
      'judgment',
      null,
      en.judgment,
      status('en.text'),
      enSources,
      'iching64.en.json',
      `[id=${id}].judgment`,
    );
    const enLines = Object.freeze(
      en.lines.map((text, index) =>
        makeText(
          record,
          'en',
          'line',
          index + 1,
          text,
          status('en.text'),
          enSources,
          'iching64.en.json',
          `[id=${id}].lines[${index}]`,
        ),
      ),
    );
    const enTuan = makeText(
      record,
      'en',
      'tuan',
      null,
      extrasEn.tuan,
      status('en.text'),
      enExtrasSources,
      'iching64.en.extras.json',
      `[id=${id}].tuan`,
    );
    const enXiang = makeText(
      record,
      'en',
      'xiang',
      null,
      extrasEn.xiang,
      status('en.text'),
      enExtrasSources,
      'iching64.en.extras.json',
      `[id=${id}].xiang`,
    );
    const enWenyan = makeText(
      record,
      'en',
      'wenyan',
      null,
      extrasEn.wenyan,
      status('en.text'),
      enExtrasSources,
      'iching64.en.extras.json',
      `[id=${id}].wenyan`,
    );

    const texts = Object.freeze([
      judgment,
      ...lines,
      tuan,
      xiang,
      wenyan,
      ...(useNine ? [useNine] : []),
      ...(useSix ? [useSix] : []),
      enJudgment,
      ...enLines,
      enTuan,
      enXiang,
      enWenyan,
    ]);

    return Object.freeze({
      datasetVersion,
      hexagramId: zh.id,
      hexagramName: zh.name,
      binary: zh.binary,
      upperTrigram: upper,
      lowerTrigram: lower,
      judgment,
      lines,
      commentary: Object.freeze({ tuan, xiang, wenyan }),
      supplementary: Object.freeze({ useNine, useSix }),
      english: Object.freeze({
        judgment: enJudgment,
        lines: enLines,
        commentary: Object.freeze({ tuan: enTuan, xiang: enXiang, wenyan: enWenyan }),
      }),
      texts,
    });
  };

  const nameEntries: NameEntry[] = dataset.names.entries.flatMap((entry) => {
    const zh = zhByBinary.get(entry.binary);
    if (!zh) return [];
    return [
      {
        id: zh.id,
        nameZh: entry.nameZh,
        nameShort: entry.nameShort,
        namePinyin: entry.namePinyin,
        nameEn: entry.nameEn,
      },
    ];
  });
  if (nameEntries.length !== 64) {
    throw new KnowledgeDataError('Name mapping must cover all 64 hexagrams');
  }
  const nameById = new Map(nameEntries.map((entry) => [entry.id, entry]));
  const exactNames = new Map<string, Set<number>>();
  const nameFields = ['nameZh', 'nameShort', 'namePinyin', 'nameEn'] as const;
  const addName = (key: string, id: number) => {
    const current = exactNames.get(key) ?? new Set<number>();
    current.add(id);
    exactNames.set(key, current);
  };
  for (const entry of nameEntries) {
    for (const field of nameFields) addName(normalizeName(entry[field]), entry.id);
  }

  const candidatesFor = (ids: Iterable<number>): NameCandidate[] =>
    [...ids]
      .map((id) => nameById.get(id))
      .filter((entry): entry is NameEntry => Boolean(entry))
      .map((entry) => ({ id: entry.id, nameZh: entry.nameZh, nameShort: entry.nameShort }));

  const getByName = (name: string): HexagramKnowledge => {
    const query = name.trim();
    if (!query) {
      throw new KnowledgeQueryError('INVALID_QUERY', 'Hexagram name must not be empty', 400);
    }
    const normalized = normalizeName(query);
    const exact = exactNames.get(normalized);
    if (exact && exact.size === 1) {
      const id = [...exact][0];
      if (id !== undefined) return buildHexagram(id);
    }
    if (exact && exact.size > 1) {
      throw new AmbiguousHexagramNameError(query, candidatesFor(exact));
    }

    const matches = new Set<number>();
    for (const entry of nameEntries) {
      if (nameFields.some((field) => normalizeName(entry[field]).includes(normalized))) {
        matches.add(entry.id);
      }
    }
    if (matches.size === 1) {
      const id = [...matches][0];
      if (id !== undefined) return buildHexagram(id);
    }
    if (matches.size > 1) {
      throw new AmbiguousHexagramNameError(query, candidatesFor(matches));
    }
    throw new KnowledgeQueryError('HEXAGRAM_NOT_FOUND', `No hexagram matches name: ${query}`, 404);
  };

  const getById = (id: number): HexagramKnowledge => {
    assertHexagramId(id);
    return buildHexagram(id);
  };

  return Object.freeze({
    datasetVersion,
    listHexagramSummaries: () =>
      Object.freeze(
        nameEntries.map((entry) =>
          Object.freeze({ id: entry.id, name: entry.nameZh, nameShort: entry.nameShort }),
        ),
      ),
    getHexagramById: getById,
    getHexagramByName: getByName,
    getHexagramTexts: (id: number): HexagramTexts => {
      const hexagram = getById(id);
      return Object.freeze({
        datasetVersion,
        hexagramId: hexagram.hexagramId,
        hexagramName: hexagram.hexagramName,
        texts: hexagram.texts,
      });
    },
    getLine: (id: number, position: number, language: KnowledgeLanguage = 'zh'): KnowledgeText => {
      assertLanguage(language);
      assertLinePosition(position);
      const hexagram = getById(id);
      const lines = language === 'zh' ? hexagram.lines : hexagram.english.lines;
      const line = lines[position - 1];
      if (!line) {
        throw new KnowledgeQueryError(
          'HEXAGRAM_NOT_FOUND',
          `Line ${position} was not found for hexagram ${id}`,
          404,
        );
      }
      return line;
    },
    getCastKnowledge: (primaryId: number, relatingId: number) => {
      assertHexagramId(primaryId);
      assertHexagramId(relatingId);
      return Object.freeze({
        primary: buildHexagram(primaryId),
        relating: buildHexagram(relatingId),
      });
    },
  });
}
