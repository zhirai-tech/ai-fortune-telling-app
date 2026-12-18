export type TarotErrorCode =
  | 'TAROT_INVALID_QUESTION'
  | 'TAROT_INVALID_SPREAD'
  | 'TAROT_DRAW_NOT_FOUND'
  | 'TAROT_MODEL_NOT_CONFIGURED'
  | 'TAROT_MODEL_UNAVAILABLE'
  | 'TAROT_MODEL_TIMEOUT'
  | 'TAROT_MODEL_OUTPUT_INVALID'
  | 'TAROT_CARD_MISMATCH';

export class TarotError extends Error {
  readonly code: TarotErrorCode;
  readonly statusCode: number;

  constructor(code: TarotErrorCode, message: string, statusCode: number) {
    super(message);
    this.name = 'TarotError';
    this.code = code;
    this.statusCode = statusCode;
  }
}
