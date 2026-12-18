import { CastInputError } from '../engine/errors.js';
import type { IChingEngine } from '../engine/types.js';
import { KnowledgeQueryError } from '../knowledge/query-errors.js';
import type { IChingKnowledgeService, KnowledgeText } from '../knowledge/query-types.js';
import type { VerificationStatus } from '../knowledge/types.js';
import { InterpretationError } from './errors.js';
import type { InterpretationCitation, InterpretationResult, PromptContext } from './types.js';

export interface GroundedContext {
  readonly cast: ReturnType<IChingEngine['cast']>;
  readonly primary: ReturnType<IChingKnowledgeService['getHexagramById']>;
  readonly relating: ReturnType<IChingKnowledgeService['getHexagramById']>;
  readonly selected: readonly KnowledgeText[];
  readonly citations: readonly InterpretationCitation[];
  readonly hexagram: InterpretationResult['hexagram'];
  readonly promptContext: PromptContext;
  readonly statuses: readonly VerificationStatus[];
}

function toCitation(text: KnowledgeText): InterpretationCitation {
  if (!text.available || !text.text) {
    throw new InterpretationError(
      'INTERPRETATION_DATA_ERROR',
      'Selected classical text is unexpectedly unavailable',
      500,
    );
  }
  return Object.freeze({
    datasetVersion: text.datasetVersion,
    hexagramId: text.hexagramId,
    hexagramName: text.hexagramName,
    contentType: text.contentType,
    position: text.position,
    text: text.text,
    verificationStatus: text.verificationStatus,
    sources: text.sources,
    revisionIds: text.revisionInfo.map((revision) => revision.id),
  });
}

/**
 * Resolves the single source of truth for a reading: cast, knowledge texts,
 * citations and prompt context. Both one-shot interpretation and follow-up use it.
 */
export function buildGroundedContext(
  engine: IChingEngine,
  knowledge: IChingKnowledgeService,
  throws: unknown,
  question: string,
): GroundedContext {
  let cast;
  try {
    cast = engine.cast(throws);
  } catch (error) {
    if (error instanceof CastInputError) throw error;
    throw error;
  }

  let primary;
  let relating;
  try {
    primary = knowledge.getHexagramById(cast.primaryHexagramId);
    relating = knowledge.getHexagramById(cast.relatingHexagramId);
  } catch (error) {
    if (error instanceof KnowledgeQueryError) {
      throw new InterpretationError(
        'INTERPRETATION_DATA_ERROR',
        'Knowledge data could not be loaded for this cast',
        500,
      );
    }
    throw error;
  }

  const selected: KnowledgeText[] = [primary.judgment];
  for (const position of cast.changingLines) {
    const line = primary.lines[position - 1];
    if (!line) {
      throw new InterpretationError(
        'INTERPRETATION_DATA_ERROR',
        `Changing line ${position} is missing from knowledge data`,
        500,
      );
    }
    selected.push(line);
  }
  if (relating.hexagramId !== primary.hexagramId) selected.push(relating.judgment);

  const statuses = [
    ...new Set(selected.map((text) => text.verificationStatus)),
  ] as VerificationStatus[];
  const missingContents: Array<{ contentType: 'wenyan'; reason: string }> = [];
  if (!primary.commentary.wenyan.available) {
    missingContents.push({
      contentType: 'wenyan',
      reason: '该卦在正式数据集中没有独立文言文本，必须明确说明缺失，不得补写。',
    });
  }

  const hexagram = Object.freeze({
    primary: Object.freeze({
      id: primary.hexagramId,
      name: primary.hexagramName,
      binary: primary.binary,
    }),
    relating: Object.freeze({
      id: relating.hexagramId,
      name: relating.hexagramName,
      binary: relating.binary,
    }),
    changingLines: cast.changingLines,
  });

  const citations = Object.freeze(selected.map(toCitation));
  const promptContext: PromptContext = {
    question,
    datasetVersion: primary.datasetVersion,
    hexagram,
    classicalTexts: citations,
    missingContents,
    verificationStatuses: statuses,
    sourceTexts: selected,
  };

  return {
    cast,
    primary,
    relating,
    selected,
    citations,
    hexagram,
    promptContext,
    statuses,
  };
}
