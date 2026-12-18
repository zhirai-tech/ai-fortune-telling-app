export type CastErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CAST_LENGTH'
  | 'INVALID_THROW'
  | 'INVALID_COIN_FACE'
  | 'INVALID_HEXAGRAM_DATA'
  | 'INVALID_HEXAGRAM_ID'
  | 'INVALID_HEXAGRAM_BINARY'
  | 'DUPLICATE_HEXAGRAM_BINARY'
  | 'DUPLICATE_HEXAGRAM_ID'
  | 'HEXAGRAM_NOT_FOUND';

export class CastEngineError extends Error {
  readonly code: CastErrorCode;
  readonly path?: string;

  constructor(code: CastErrorCode, message: string, path?: string) {
    super(message);
    this.name = 'CastEngineError';
    this.code = code;
    this.path = path;
  }
}

export class CastInputError extends CastEngineError {
  constructor(code: CastErrorCode, message: string, path?: string) {
    super(code, message, path);
    this.name = 'CastInputError';
  }
}

export class HexagramDataError extends CastEngineError {
  constructor(code: CastErrorCode, message: string, path?: string) {
    super(code, message, path);
    this.name = 'HexagramDataError';
  }
}
