export type InterpretationErrorCode =
  | 'INVALID_QUESTION'
  | 'INVALID_MODEL'
  | 'INVALID_MESSAGES'
  | 'MODEL_NOT_CONFIGURED'
  | 'MODEL_UNAVAILABLE'
  | 'MODEL_TIMEOUT'
  | 'MODEL_HTTP_ERROR'
  | 'MODEL_AUTH_ERROR'
  | 'MODEL_NOT_FOUND'
  | 'MODEL_RATE_LIMITED'
  | 'MODEL_ID_MISMATCH'
  | 'MODEL_OUTPUT_INVALID'
  | 'MODEL_UNSUPPORTED_QUOTE'
  | 'MODEL_HEXAGRAM_MISMATCH'
  | 'MODEL_LINE_MISMATCH'
  | 'INTERPRETATION_DATA_ERROR';

export class InterpretationError extends Error {
  readonly code: InterpretationErrorCode;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(
    code: InterpretationErrorCode,
    message: string,
    statusCode: number,
    details?: unknown,
  ) {
    super(message);
    this.name = 'InterpretationError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}
