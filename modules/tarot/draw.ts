import { randomInt, randomUUID } from 'node:crypto';
import { TAROT_CARDS, type TarotCard } from './cards.js';
import type { TarotDraw, TarotDrawnCard, TarotSpread, TarotSpreadPosition } from './types.js';

export const TAROT_SPREADS: readonly TarotSpread[] = [
  {
    id: 'three-card',
    name: '三牌阵',
    description: '过去 · 现在 · 未来',
    positions: [
      { key: 'past', label: '过去', prompt: '影响这件事的背景与已发生的模式' },
      { key: 'present', label: '现在', prompt: '当前真实处境与主要张力' },
      { key: 'future', label: '未来', prompt: '按当前方向发展的可能趋势' },
    ],
  },
];

export function getTarotSpread(id: string | undefined): TarotSpread | null {
  if (!id) return TAROT_SPREADS[0] ?? null;
  return TAROT_SPREADS.find((spread) => spread.id === id) ?? null;
}

export type RandomIndex = (max: number) => number;

export interface DrawTarotOptions {
  readonly randomIndex?: RandomIndex;
  readonly now?: () => Date;
  readonly id?: () => string;
}

function validateQuestion(question: string): string {
  const trimmed = question.trim();
  if (!trimmed) throw new Error('Question must not be empty');
  if (trimmed.length > 1000) throw new Error('Question is too long (max 1000)');
  return trimmed;
}

function shuffle<T>(items: readonly T[], randomIndex: RandomIndex): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = randomIndex(index + 1);
    const current = result[index];
    const other = result[swap];
    if (current === undefined || other === undefined) continue;
    result[index] = other;
    result[swap] = current;
  }
  return result;
}

function positionFor(spread: TarotSpread, index: number): TarotSpreadPosition {
  const position = spread.positions[index];
  if (!position) throw new Error(`Spread ${spread.id} is missing position ${index + 1}`);
  return position;
}

/**
 * Draws a tarot spread with real card selection and orientations. The model never
 * chooses cards; it only receives this completed result for interpretation.
 */
export function drawTarot(
  question: string,
  spreadId: string | undefined,
  options: DrawTarotOptions = {},
): TarotDraw {
  const spread = getTarotSpread(spreadId);
  if (!spread) throw new Error('Unknown spread');
  const normalizedQuestion = validateQuestion(question);
  const randomIndex = options.randomIndex ?? ((max) => randomInt(max));
  const now = options.now ?? (() => new Date());
  const makeId = options.id ?? (() => `tarot-${randomUUID()}`);

  const cards = shuffle(TAROT_CARDS, randomIndex).slice(0, spread.positions.length);
  const drawn: TarotDrawnCard[] = cards.map((card: TarotCard, index) => {
    const position = positionFor(spread, index);
    return {
      position: position.key,
      positionLabel: position.label,
      orientation: randomIndex(2) === 1 ? 'reversed' : 'upright',
      card,
    };
  });

  return {
    id: makeId(),
    question: normalizedQuestion,
    spreadId: spread.id,
    spreadName: spread.name,
    drawnAt: now().toISOString(),
    cards: drawn,
  };
}
