export type BaziErrorCode =
  | 'BAZI_INVALID_DATE'
  | 'BAZI_INVALID_TIME'
  | 'BAZI_UNSUPPORTED_TIMEZONE'
  | 'BAZI_LUNAR_NOT_SUPPORTED'
  | 'BAZI_CHART_NOT_FOUND'
  | 'BAZI_MODEL_NOT_CONFIGURED'
  | 'BAZI_MODEL_UNAVAILABLE'
  | 'BAZI_MODEL_TIMEOUT'
  | 'BAZI_MODEL_EMPTY_OUTPUT'
  | 'BAZI_MODEL_JSON_INVALID'
  | 'BAZI_MODEL_TRUNCATED'
  | 'BAZI_MODEL_FIELDS_MISSING'
  | 'BAZI_MODEL_OUTPUT_INVALID';

export class BaziError extends Error {
  readonly code: BaziErrorCode;
  readonly statusCode: number;

  constructor(code: BaziErrorCode, message: string, statusCode: number) {
    super(message);
    this.name = 'BaziError';
    this.code = code;
    this.statusCode = statusCode;
  }
}
