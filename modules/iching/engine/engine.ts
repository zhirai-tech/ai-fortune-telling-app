import { facesToLineValue, isChangingLine, yinYangFromLineValue } from './coins.js';
import { CastInputError, HexagramDataError } from './errors.js';
import { lookupHexagramId } from './hexagram-index.js';
import type {
  CastInput,
  CastLine,
  CastResult,
  CoinFace,
  CoinThrow,
  HexagramIndex,
  IChingEngine,
  LinePosition,
  LineValue,
} from './types.js';

function invalidInput(
  code: 'INVALID_INPUT' | 'INVALID_CAST_LENGTH' | 'INVALID_THROW' | 'INVALID_COIN_FACE',
  message: string,
  path?: string,
): CastInputError {
  return new CastInputError(code, message, path);
}

export function normalizeCastInput(input: unknown): CastInput {
  if (!Array.isArray(input)) {
    throw invalidInput('INVALID_INPUT', 'Cast input must be an array of six throws');
  }
  if (input.length !== 6) {
    if (input.length === 18 && input.every((face) => face === 'back' || face === 'front')) {
      throw invalidInput(
        'INVALID_THROW',
        'A flat list of 18 faces must be grouped into six throws of three faces',
        'throws',
      );
    }
    throw invalidInput(
      'INVALID_CAST_LENGTH',
      `Cast input must contain exactly six throws (18 coin faces), got ${input.length} throws`,
      'throws',
    );
  }

  const throws: CoinThrow[] = [];
  for (let throwIndex = 0; throwIndex < 6; throwIndex += 1) {
    const group = input[throwIndex];
    if (!Array.isArray(group) || group.length !== 3) {
      throw invalidInput(
        'INVALID_THROW',
        `Throw ${throwIndex + 1} must contain exactly three coin faces`,
        `throws[${throwIndex}]`,
      );
    }
    const faces: CoinFace[] = [];
    for (let faceIndex = 0; faceIndex < 3; faceIndex += 1) {
      const face = group[faceIndex];
      if (face !== 'back' && face !== 'front') {
        throw invalidInput(
          'INVALID_COIN_FACE',
          `Invalid coin face at throw ${throwIndex + 1}, coin ${faceIndex + 1}: ${String(face)}`,
          `throws[${throwIndex}][${faceIndex}]`,
        );
      }
      faces.push(face);
    }
    throws.push(Object.freeze(faces) as unknown as CoinThrow);
  }

  return Object.freeze(throws) as unknown as CastInput;
}

function binaryFromLines(lines: readonly CastLine[]): string {
  return lines
    .slice()
    .reverse()
    .map((line) => (line.yinYang === 'yang' ? '1' : '0'))
    .join('');
}

export function castIChing(input: unknown, index: HexagramIndex): CastResult {
  const normalized = normalizeCastInput(input);
  const lines: CastLine[] = [];

  for (let position = 1; position <= 6; position += 1) {
    const faces = normalized[position - 1];
    if (!faces) {
      throw invalidInput('INVALID_THROW', `Missing throw for position ${position}`);
    }
    const value = facesToLineValue(faces);
    const line: CastLine = Object.freeze({
      position: position as LinePosition,
      faces,
      value,
      yinYang: yinYangFromLineValue(value),
      changing: isChangingLine(value),
    });
    lines.push(line);
  }

  const primaryBinary = binaryFromLines(lines);
  const primaryHexagramId = lookupHexagramId(index, primaryBinary);

  const changingLines: LinePosition[] = lines
    .filter((line) => line.changing)
    .map((line) => line.position);

  const relatingLines = lines.map((line) => {
    if (!line.changing) return line.yinYang === 'yang' ? '1' : '0';
    return line.yinYang === 'yang' ? '0' : '1';
  });
  const relatingBinary = relatingLines.slice().reverse().join('');
  const relatingHexagramId = lookupHexagramId(index, relatingBinary);
  const normalizedInput = normalized.map((throwFaces) => throwFaces.join('/')).join('|');

  return Object.freeze({
    lines: Object.freeze(lines),
    values: Object.freeze(lines.map((line) => line.value)) as readonly LineValue[],
    primaryBinary,
    primaryHexagramId,
    changingLines: Object.freeze(changingLines),
    relatingBinary,
    relatingHexagramId,
    normalizedInput,
  });
}

export function createIChingEngine(index: HexagramIndex): IChingEngine {
  if (index.byBinary.size !== 64 || index.byId.size !== 64) {
    throw new HexagramDataError('INVALID_HEXAGRAM_DATA', 'Hexagram index must contain 64 records');
  }
  return Object.freeze({
    cast(input: unknown): CastResult {
      return castIChing(input, index);
    },
  });
}
