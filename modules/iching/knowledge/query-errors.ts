import type { NameCandidate } from './query-types.js';

export type KnowledgeErrorCode =
  | 'INVALID_HEXAGRAM_ID'
  | 'HEXAGRAM_NOT_FOUND'
  | 'INVALID_LINE_POSITION'
  | 'INVALID_LANGUAGE'
  | 'INVALID_QUERY'
  | 'AMBIGUOUS_HEXAGRAM_NAME'
  | 'KNOWLEDGE_DATA_ERROR';

export class KnowledgeQueryError extends Error {
  readonly code: KnowledgeErrorCode;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(code: KnowledgeErrorCode, message: string, statusCode: number, details?: unknown) {
    super(message);
    this.name = 'KnowledgeQueryError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class AmbiguousHexagramNameError extends KnowledgeQueryError {
  readonly candidates: readonly NameCandidate[];

  constructor(query: string, candidates: readonly NameCandidate[]) {
    super('AMBIGUOUS_HEXAGRAM_NAME', `Hexagram name is ambiguous: ${query}`, 409, candidates);
    this.name = 'AmbiguousHexagramNameError';
    this.candidates = candidates;
  }
}

export class KnowledgeDataError extends KnowledgeQueryError {
  constructor(message: string) {
    super('KNOWLEDGE_DATA_ERROR', message, 500);
    this.name = 'KnowledgeDataError';
  }
}
