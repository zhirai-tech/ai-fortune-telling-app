import { createHash } from 'node:crypto';
import type { ExtrasRecord, HexagramZh, Revision, VerificationStatus } from './types.js';

export interface CleanResult<T> {
  data: T;
  revisions: Revision[];
}

const SHORT_NAME_BY_ID: Record<number, string> = {
  10: '履',
  12: '否',
  13: '同人',
};

const JUDGMENT_COMPLETIONS: Record<number, { text: string; evidence: string }> = {
  2: {
    text: '元亨，利牝马之贞。君子有攸往，先迷后得主，利西南得朋，东北丧朋。安贞，吉。',
    evidence:
      'qiuqian-skill data/hexagrams-1-64.json @ d527d87d9a3c3e5720475796f7e9784010a322db (MIT; source ctext.org). The legacy value stopped after the first sentence.',
  },
  29: {
    text: '习坎，有孚，维心亨。行有尚。',
    evidence:
      'qiuqian-skill data/hexagrams-1-64.json @ d527d87d9a3c3e5720475796f7e9784010a322db (MIT; source ctext.org). The legacy value omitted the opening hexagram phrase.',
  },
};

const USE_NINE = '用九：见群龙无首，吉。';
const USE_SIX = '用六：利永贞。';
const USE_EVIDENCE =
  'qiuqian-skill data/hexagrams-1-64.json @ d527d87d9a3c3e5720475796f7e9784010a322db (MIT; source ctext.org)';

function revision(
  sourceFile: string,
  fieldPath: string,
  before: string,
  after: string,
  reason: string,
  evidence: string,
  status: VerificationStatus,
): Revision {
  return {
    id: `${sourceFile}:${fieldPath}:${createHash('sha1').update(`${before}|${after}|${reason}`).digest('hex').slice(0, 12)}`,
    sourceFile,
    fieldPath,
    before,
    after,
    reason,
    evidence,
    status,
  };
}

function replaceLeadingTriple(text: string, prefix: string): string {
  if (!text.startsWith("'''")) return text;
  return `${prefix}${text.slice(3).trimStart()}`;
}

function fixQianQian(text: string): string {
  return text.replaceAll('干干', '乾乾');
}

export function cleanZhHexagrams(source: HexagramZh[]): CleanResult<HexagramZh[]> {
  const revisions: Revision[] = [];
  const data = source.map((record) => {
    const next: HexagramZh = { ...record, lines: [...record.lines] };

    if (record.judgment.startsWith("'''")) {
      const shortName = SHORT_NAME_BY_ID[record.id];
      if (!shortName) {
        throw new Error(`No short name mapping for hexagram ${record.id}`);
      }
      next.judgment = replaceLeadingTriple(record.judgment, shortName);
      revisions.push(
        revision(
          'iching64.zh.json',
          `[id=${record.id}].judgment`,
          record.judgment,
          next.judgment,
          'The leading triple quote is a placeholder for the hexagram short name.',
          `qiuqian-skill index-64-full.json @ d527d87d9a3c3e5720475796f7e9784010a322db identifies id ${record.id} as ${shortName}.`,
          'VERIFIED',
        ),
      );
    }

    const completion = JUDGMENT_COMPLETIONS[record.id];
    if (completion) {
      revisions.push(
        revision(
          'iching64.zh.json',
          `[id=${record.id}].judgment`,
          next.judgment,
          completion.text,
          'The legacy judgment is incomplete; the missing canonical text is restored from the stated reference.',
          completion.evidence,
          'PARTIALLY_VERIFIED',
        ),
      );
      next.judgment = completion.text;
    }

    if (record.id === 1) {
      for (let index = 0; index < next.lines.length; index += 1) {
        const before = next.lines[index] ?? '';
        const after = fixQianQian(before);
        if (after !== before) {
          next.lines[index] = after;
          revisions.push(
            revision(
              'iching64.zh.json',
              `[id=1].lines[${index}]`,
              before,
              after,
              'Targeted correction of the Qian hexagram phrase "终日干干" to "终日乾乾"; other 干 characters are left untouched.',
              'qiuqian-skill hexagrams-1-64.json uses 終日乾乾; OpenCC tw->cn converts 乾 to 干, explaining the artifact.',
              'VERIFIED',
            ),
          );
        }
      }
      next.useNine = USE_NINE;
      revisions.push(
        revision(
          'iching64.zh.json',
          '[id=1].useNine',
          '',
          USE_NINE,
          'The legacy data contained 384 line texts but omitted the Qian 用九 line.',
          USE_EVIDENCE,
          'VERIFIED',
        ),
      );
    }

    if (record.id === 2) {
      next.useSix = USE_SIX;
      revisions.push(
        revision(
          'iching64.zh.json',
          '[id=2].useSix',
          '',
          USE_SIX,
          'The legacy data contained 384 line texts but omitted the Kun 用六 line.',
          USE_EVIDENCE,
          'VERIFIED',
        ),
      );
    }

    return next;
  });

  return { data, revisions };
}

export function cleanZhExtras(source: ExtrasRecord[]): CleanResult<ExtrasRecord[]> {
  const revisions: Revision[] = [];
  const data = source.map((record) => {
    const next: ExtrasRecord = { ...record };

    const fields: Array<{ key: 'tuan' | 'xiang' | 'wenyan'; prefix: string }> = [
      { key: 'tuan', prefix: '彖曰：' },
      { key: 'xiang', prefix: '象曰：' },
      { key: 'wenyan', prefix: '文言曰：' },
    ];

    for (const field of fields) {
      const before = next[field.key];
      if (before.startsWith("'''")) {
        const after = replaceLeadingTriple(before, field.prefix);
        next[field.key] = after;
        revisions.push(
          revision(
            'iching64.zh.extras.json',
            `[id=${record.id}].${field.key}`,
            before,
            after,
            'The leading triple quote is a placeholder for the traditional commentary label.',
            'The field is a 彖/象/文言 field; the label is restored without changing the body text.',
            'VERIFIED',
          ),
        );
      }

      if (record.id === 1) {
        const beforeQian = next[field.key];
        const afterQian = fixQianQian(beforeQian);
        if (afterQian !== beforeQian) {
          next[field.key] = afterQian;
          revisions.push(
            revision(
              'iching64.zh.extras.json',
              `[id=1].${field.key}`,
              beforeQian,
              afterQian,
              'Targeted correction of the Qian hexagram phrase "干干"; other 干 characters are left untouched.',
              'qiuqian-skill and the received text use 乾乾; OpenCC tw->cn produced 干干.',
              'VERIFIED',
            ),
          );
        }
      }
    }

    return next;
  });

  return { data, revisions };
}
