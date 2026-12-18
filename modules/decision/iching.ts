import type { IChingEngine, CastResult } from '../iching/engine/types.js';
import type { IChingKnowledgeService, KnowledgeText } from '../iching/knowledge/query-types.js';
import { generateRandomCastInput } from '../iching/engine/random.js';
import { localIChingReflection } from './local-analysis.js';
import type { DecisionIChing, DecisionUnderstanding, IChingCitation } from './types.js';

const TRIGRAM_BITS_TO_NAME: Record<string, string> = {
  '111': '乾',
  '110': '兑',
  '101': '离',
  '100': '震',
  '011': '巽',
  '010': '坎',
  '001': '艮',
  '000': '坤',
};

function citation(text: KnowledgeText): IChingCitation | null {
  if (!text.available || !text.text) return null;
  return {
    hexagramId: text.hexagramId,
    hexagramName: text.hexagramName,
    contentType: text.contentType,
    position: text.position,
    text: text.text,
    verificationStatus: text.verificationStatus,
    sources: text.sources,
  };
}

export function buildIChingReading(
  understanding: DecisionUnderstanding,
  engine: IChingEngine,
  knowledge: IChingKnowledgeService,
  castInput: unknown = generateRandomCastInput(),
): DecisionIChing {
  const cast: CastResult = engine.cast(castInput);
  const primary = knowledge.getHexagramById(cast.primaryHexagramId);
  const relating = knowledge.getHexagramById(cast.relatingHexagramId);

  const texts: KnowledgeText[] = [primary.judgment];
  for (const position of cast.changingLines) {
    const line = primary.lines[position - 1];
    if (line) texts.push(line);
  }
  if (relating.hexagramId !== primary.hexagramId) texts.push(relating.judgment);
  const citations = texts.map(citation).filter((item): item is IChingCitation => item !== null);

  const upper = TRIGRAM_BITS_TO_NAME[primary.upperTrigram] ?? primary.upperTrigram;
  const lower = TRIGRAM_BITS_TO_NAME[primary.lowerTrigram] ?? primary.lowerTrigram;
  const trigramNote = `本卦上卦为${upper}，下卦为${lower}。这只是卦象结构说明，不直接等同于对现实选项的评分。`;

  const base: DecisionIChing = {
    primary: {
      id: primary.hexagramId,
      name: primary.hexagramName,
      binary: primary.binary,
      upperTrigram: primary.upperTrigram,
      lowerTrigram: primary.lowerTrigram,
    },
    relating: {
      id: relating.hexagramId,
      name: relating.hexagramName,
      binary: relating.binary,
    },
    changingLines: cast.changingLines.map(Number),
    citations,
    trigramNote,
    reflection: '',
  };
  return { ...base, reflection: localIChingReflection(understanding, base) };
}
