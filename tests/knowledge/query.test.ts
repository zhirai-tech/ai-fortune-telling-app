import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadDataset } from '../../modules/iching/knowledge/load.js';
import {
  AmbiguousHexagramNameError,
  KnowledgeQueryError,
} from '../../modules/iching/knowledge/query-errors.js';
import { createKnowledgeService } from '../../modules/iching/knowledge/query.js';

const dataset = loadDataset();
const service = createKnowledgeService(dataset);
const dataDir = path.resolve('data/iching/v1');

function fileHashes(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const file of readdirSync(dataDir).sort()) {
    result[file] = createHash('sha256')
      .update(readFileSync(path.join(dataDir, file)))
      .digest('hex');
  }
  return result;
}

describe('I Ching knowledge query service', () => {
  it('queries all 64 hexagrams by ID', () => {
    for (let id = 1; id <= 64; id += 1) {
      const hexagram = service.getHexagramById(id);
      const source = dataset.hexagramsZh.find((item) => item.id === id);
      expect(hexagram.hexagramId).toBe(id);
      expect(hexagram.hexagramName).toBe(source?.name);
      expect(hexagram.binary).toBe(source?.binary);
      expect(hexagram.lines).toHaveLength(6);
      expect(hexagram.judgment.text).toBe(source?.judgment);
      expect(hexagram.upperTrigram).toHaveLength(3);
      expect(hexagram.lowerTrigram).toHaveLength(3);
    }
  });

  it('queries all 64 x 6 line positions from the actual source text', () => {
    for (const source of dataset.hexagramsZh) {
      for (let position = 1; position <= 6; position += 1) {
        const line = service.getLine(source.id, position);
        expect(line.position).toBe(position);
        expect(line.language).toBe('zh');
        expect(line.text).toBe(source.lines[position - 1]);
        expect(line.available).toBe(true);
        expect(line.verificationStatus).toBe('PARTIALLY_VERIFIED');
      }
    }
  });

  it('returns English content with an explicit unverified status', () => {
    const line = service.getLine(1, 1, 'en');
    const source = dataset.hexagramsEn.find((item) => item.id === 1);
    expect(line.language).toBe('en');
    expect(line.text).toBe(source?.lines[0]);
    expect(line.verificationStatus).toBe('UNVERIFIED');
    expect(line.sources.some((item) => item.id === 'legacy:iching64.en.json')).toBe(true);
  });

  it('returns commentary and explicitly marks missing Wenyan', () => {
    const qian = service.getHexagramById(1);
    expect(qian.commentary.tuan.text).toBe(dataset.extrasZh.find((item) => item.id === 1)?.tuan);
    expect(qian.commentary.wenyan.available).toBe(true);
    expect(qian.commentary.wenyan.verificationStatus).toBe('PARTIALLY_VERIFIED');

    const tun = service.getHexagramById(3);
    expect(tun.commentary.wenyan.available).toBe(false);
    expect(tun.commentary.wenyan.text).toBeNull();
    expect(
      tun.texts.some((text) => text.contentType === 'wenyan' && text.available === false),
    ).toBe(true);
    expect(tun.english.commentary.tuan.available).toBe(false);
    expect(tun.english.commentary.wenyan.available).toBe(false);
  });

  it('returns 用九/用六 only where the dataset has them', () => {
    expect(service.getHexagramById(1).supplementary.useNine?.text).toBe('用九：见群龙无首，吉。');
    expect(service.getHexagramById(1).supplementary.useSix).toBeNull();
    expect(service.getHexagramById(2).supplementary.useSix?.text).toBe('用六：利永贞。');
    expect(service.getHexagramById(2).supplementary.useNine).toBeNull();
    expect(service.getHexagramById(3).supplementary.useNine).toBeNull();
    expect(service.getHexagramById(3).supplementary.useSix).toBeNull();
  });

  it('queries texts with dataset version, sources and revision linkage', () => {
    const collection = service.getHexagramTexts(10);
    expect(collection.datasetVersion).toBe('1.0.0');
    expect(collection.hexagramId).toBe(10);
    expect(collection.hexagramName).toBe('天泽履');
    const judgment = collection.texts.find(
      (text) => text.language === 'zh' && text.contentType === 'judgment',
    );
    expect(judgment?.sources.some((source) => source.id === 'qiuqian-skill')).toBe(true);
    expect(judgment?.sources.some((source) => source.id === 'ctext')).toBe(true);
    expect(judgment?.revisionInfo.length).toBeGreaterThan(0);
    expect(judgment?.verificationStatus).toBe('PARTIALLY_VERIFIED');

    const qian = service.getHexagramById(1);
    expect(qian.judgment.revisionInfo).toEqual([]);
    expect(qian.lines[2]?.revisionInfo.length).toBeGreaterThan(0);
    expect(qian.supplementary.useNine?.revisionInfo.length).toBeGreaterThan(0);
    expect(qian.commentary.tuan.revisionInfo.length).toBeGreaterThan(0);
  });

  it('queries by exact full name, short name, pinyin and English candidate name', () => {
    expect(service.getHexagramByName('乾为天').hexagramId).toBe(1);
    expect(service.getHexagramByName('乾').hexagramId).toBe(1);
    expect(service.getHexagramByName('qian').hexagramId).toBe(1);
    expect(service.getHexagramByName('Initiating').hexagramId).toBe(1);
  });

  it('reports unknown names and ambiguous names explicitly', () => {
    expect(() => service.getHexagramByName('不存在的卦')).toThrow(KnowledgeQueryError);
    expect(() => service.getHexagramByName('')).toThrow(KnowledgeQueryError);
    try {
      service.getHexagramByName('天');
      throw new Error('Expected an ambiguity error');
    } catch (error) {
      expect(error).toBeInstanceOf(AmbiguousHexagramNameError);
      expect((error as AmbiguousHexagramNameError).candidates.length).toBeGreaterThan(1);
    }
  });

  it('rejects invalid IDs, positions and languages', () => {
    for (const id of [0, -1, 1.5, Number.NaN]) {
      expect(() => service.getHexagramById(id)).toThrow(KnowledgeQueryError);
    }
    expect(() => service.getHexagramById(999)).toThrow(KnowledgeQueryError);
    for (const position of [0, 7, 1.5, Number.NaN]) {
      expect(() => service.getLine(1, position)).toThrow(KnowledgeQueryError);
    }
    expect(() => service.getLine(1, 1, 'fr' as never)).toThrow(KnowledgeQueryError);
  });

  it('returns primary/relating knowledge without recalculating a cast', () => {
    const pair = service.getCastKnowledge(2, 1);
    expect(pair.primary.hexagramName).toBe('坤为地');
    expect(pair.relating.hexagramName).toBe('乾为天');
    expect(pair.primary.binary).toBe('000000');
    expect(pair.relating.binary).toBe('111111');
  });

  it('does not modify the formal data files during queries', () => {
    const before = fileHashes();
    for (let id = 1; id <= 64; id += 1) {
      service.getHexagramById(id);
      service.getHexagramTexts(id);
      for (let position = 1; position <= 6; position += 1) service.getLine(id, position);
    }
    service.getHexagramByName('乾为天');
    service.getCastKnowledge(2, 1);
    expect(fileHashes()).toEqual(before);
  });
});
